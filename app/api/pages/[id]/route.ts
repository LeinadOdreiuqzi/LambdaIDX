import { NextRequest, NextResponse } from "next/server";
import { PageService } from "@/services/page-service";
import { revalidatePath } from "next/cache";
import {
  idSchema,
  updatePageContentSchema,
  updatePageMetadataSchema,
  validateBody,
} from "@/lib/validation";
import { requireAdminSession, AuthError } from "@/lib/auth";

/**
 * GET /api/pages/[id] - Get a single page by ID
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminSession();

    const { id } = await params;

    // Validate ID format
    const idValidation = idSchema.safeParse(id);
    if (!idValidation.success) {
      return NextResponse.json(
        { success: false, error: "Invalid ID format" },
        { status: 400 }
      );
    }

    const page = await PageService.getPageById(idValidation.data);

    if (!page) {
      return NextResponse.json(
        { success: false, error: "Page not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: page,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("GET /api/pages/[id] error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch page" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/pages/[id] - Update page content (Admin Protected)
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // 1. Validar sesion de administrador
    await requireAdminSession();

    const { id } = await params;

    // Validate ID format
    const idValidation = idSchema.safeParse(id);
    if (!idValidation.success) {
      return NextResponse.json(
        { success: false, error: "Invalid ID format" },
        { status: 400 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid JSON body" },
        { status: 400 }
      );
    }

    const hasContentFields = body.contentJson !== undefined || body.excerpt !== undefined;
    const hasMetadataFields =
      body.title !== undefined ||
      body.metaTitle !== undefined ||
      body.metaDescription !== undefined ||
      body.canonicalUrl !== undefined ||
      body.isFeatured !== undefined;

    if (!hasContentFields && !hasMetadataFields) {
      return NextResponse.json(
        { success: false, error: "No fields to update" },
        { status: 400 }
      );
    }

    let updated = null;
    let titleChanged = false;

    // Update content
    if (hasContentFields) {
      const validation = validateBody(updatePageContentSchema, body);
      if (!validation.success) {
        return NextResponse.json(
          { success: false, error: validation.error },
          { status: 400 }
        );
      }

      updated = await PageService.updatePageContent(
        idValidation.data,
        validation.data.contentJson || { type: "doc", content: [] },
        validation.data.excerpt
      );

      if (!updated) {
        return NextResponse.json(
          { success: false, error: "Failed to update page content" },
          { status: 500 }
        );
      }
    }

    // Update metadata (supports combined content + metadata payloads)
    if (hasMetadataFields) {
      const validation = validateBody(updatePageMetadataSchema, body);
      if (!validation.success) {
        return NextResponse.json(
          { success: false, error: validation.error },
          { status: 400 }
        );
      }

      updated = await PageService.updatePageMetadata(
        idValidation.data,
        validation.data
      );

      if (!updated) {
        return NextResponse.json(
          { success: false, error: "Failed to update page metadata" },
          { status: 500 }
        );
      }

      titleChanged = Boolean(validation.data.title);
    }

    if (updated) {
      if (updated.status === "PUBLISHED") {
        const breadcrumbs = await PageService.getBreadcrumbs({ path: updated.path, id: updated.id });
        const canonicalHref = breadcrumbs.at(-1)?.href || `/index/${updated.slug}`;
        revalidatePath(canonicalHref);
      }
      if (titleChanged) {
        revalidatePath("/admin", "layout");
      }
    }

    return NextResponse.json({
      success: true,
      data: updated,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("PUT /api/pages/[id] error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update page" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/pages/[id] - Delete a page (Admin Protected)
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // 1. Validar sesion de administrador
    await requireAdminSession();

    const { id } = await params;

    // Validate ID format
    const idValidation = idSchema.safeParse(id);
    if (!idValidation.success) {
      return NextResponse.json(
        { success: false, error: "Invalid ID format" },
        { status: 400 }
      );
    }

    const success = await PageService.deletePage(idValidation.data);

    if (!success) {
      return NextResponse.json(
        { success: false, error: "Failed to delete page" },
        { status: 500 }
      );
    }

    revalidatePath("/index");
    revalidatePath("/admin", "layout");

    return NextResponse.json({
      success: true,
      message: "Page deleted successfully",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("DELETE /api/pages/[id] error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete page" },
      { status: 500 }
    );
  }
}
