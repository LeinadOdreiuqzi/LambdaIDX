import { NextRequest, NextResponse } from "next/server";
import { PageService } from "@/services/page-service";
import { idSchema, addResourceSchema } from "@/lib/validation";
import { RelationType } from "@prisma/client";
import { requireAdminSession, AuthError } from "@/lib/auth";
import { z } from "zod";

const relationPayloadSchema = z.object({
  targetId: idSchema,
  type: z.enum(["PREREQUISITE", "NEXT_STEP", "RELATED", "REFERENCE", "CHILD_TOPIC"]).default("RELATED"),
});

const tagPayloadSchema = z.object({
  tag: z.string().trim().min(1, "Tag name is required").max(60, "Tag name is too long"),
});

const removeResourcePayloadSchema = z.object({
  resourceId: idSchema,
});

/**
 * GET /api/pages/[id]/relations - Fetch relations, tags, and resources for a page
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminSession();

    const { id } = await params;

    const idValidation = idSchema.safeParse(id);
    if (!idValidation.success) {
      return NextResponse.json(
        { success: false, error: "Invalid ID format" },
        { status: 400 }
      );
    }

    const data = await PageService.getRelationsAndResources(idValidation.data, true);

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("GET /api/pages/[id]/relations error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch relations" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/pages/[id]/relations - Mutate relations, tags, or resources for a page (Admin Protected)
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // 1. Validar sesion de administrador
    await requireAdminSession();

    const { id } = await params;

    const idValidation = idSchema.safeParse(id);
    if (!idValidation.success) {
      return NextResponse.json(
        { success: false, error: "Invalid ID format" },
        { status: 400 }
      );
    }

    let body: { action?: unknown; payload?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
    }
    const { action, payload } = body;

    const pageId = idValidation.data;

    switch (action) {
      case "add_relation": {
        const parsed = relationPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          return NextResponse.json(
            { success: false, error: parsed.error.issues.map((e) => e.message).join(", ") },
            { status: 400 }
          );
        }
        const rel = await PageService.addPageRelation(
          pageId,
          parsed.data.targetId,
          parsed.data.type as RelationType
        );
        return NextResponse.json({ success: true, data: rel });
      }

      case "remove_relation": {
        const parsed = relationPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          return NextResponse.json(
            { success: false, error: parsed.error.issues.map((e) => e.message).join(", ") },
            { status: 400 }
          );
        }
        const res = await PageService.removePageRelation(
          pageId,
          parsed.data.targetId,
          parsed.data.type as RelationType
        );
        return NextResponse.json({ success: true, data: res });
      }

      case "add_tag": {
        const parsed = tagPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          return NextResponse.json(
            { success: false, error: parsed.error.issues.map((e) => e.message).join(", ") },
            { status: 400 }
          );
        }
        const createdTag = await PageService.addPageTag(pageId, parsed.data.tag);
        return NextResponse.json({ success: true, data: createdTag });
      }

      case "remove_tag": {
        const parsed = tagPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          return NextResponse.json(
            { success: false, error: parsed.error.issues.map((e) => e.message).join(", ") },
            { status: 400 }
          );
        }
        const res = await PageService.removePageTag(pageId, parsed.data.tag);
        return NextResponse.json({ success: true, data: res });
      }

      case "add_resource": {
        const validation = addResourceSchema.safeParse(payload);
        if (!validation.success) {
          return NextResponse.json(
            { success: false, error: validation.error.issues.map((e) => e.message).join(", ") },
            { status: 400 }
          );
        }
        const res = await PageService.addPageResource(pageId, validation.data);
        return NextResponse.json({ success: true, data: res });
      }

      case "remove_resource": {
        const parsed = removeResourcePayloadSchema.safeParse(payload);
        if (!parsed.success) {
          return NextResponse.json(
            { success: false, error: parsed.error.issues.map((e) => e.message).join(", ") },
            { status: 400 }
          );
        }
        const res = await PageService.removePageResource(parsed.data.resourceId, pageId);
        if (!res) {
          return NextResponse.json(
            { success: false, error: "Resource not found for this page" },
            { status: 404 }
          );
        }
        return NextResponse.json({ success: true, data: res });
      }

      default:
        return NextResponse.json({ success: false, error: "Invalid action" }, { status: 400 });
    }
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("POST /api/pages/[id]/relations error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to process relation mutation" },
      { status: 500 }
    );
  }
}
