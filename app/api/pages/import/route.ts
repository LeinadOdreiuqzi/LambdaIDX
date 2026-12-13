import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { PageService } from "@/services/page-service";
import { importTreeSchema, validateBody } from "@/lib/validation";
import { requireAdminSession, AuthError } from "@/lib/auth";

/**
 * POST /api/pages/import - Bulk-import a hierarchical JSON tree of pages (Admin Protected)
 */
export async function POST(request: NextRequest) {
  try {
    const session = await requireAdminSession();

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid JSON payload" },
        { status: 400 }
      );
    }

    const normalizedBody = Array.isArray(rawBody) ? { nodes: rawBody } : rawBody;
    const validation = validateBody(importTreeSchema, normalizedBody);
    if (!validation.success) {
      return NextResponse.json(
        { success: false, error: validation.error },
        { status: 400 }
      );
    }

    const result = await PageService.importTree(
      validation.data.nodes,
      validation.data.parentId ?? null
    );

    console.info(
      `[AdminImport] User ${session.email} imported ${result.importedCount} nodes (parentId=${validation.data.parentId ?? "root"})`
    );

    revalidatePath("/", "layout");
    revalidatePath("/index", "layout");
    revalidatePath("/admin", "layout");

    return NextResponse.json(
      {
        success: true,
        data: result,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }

    const message = error instanceof Error ? error.message : "Failed to import tree";
    const isClientError =
      message.includes("not found") ||
      message.includes("exceeds maximum");

    console.error("POST /api/pages/import error:", error);
    return NextResponse.json(
      { success: false, error: message },
      { status: isClientError ? 400 : 500 }
    );
  }
}
