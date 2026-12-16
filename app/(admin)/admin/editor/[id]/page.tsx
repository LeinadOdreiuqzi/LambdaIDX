"use client";

import React, { use } from "react";
import { EditorPage } from "@/components/features/editor/editor-page";

interface AdminEditorPageProps {
  params: Promise<{ id: string }>;
}

export default function AdminEditorPage({ params }: AdminEditorPageProps) {
  const { id } = use(params);

  return (
    <EditorPage
      pageId={id}
      onPublish={(pageId) => {
        console.log("Page published:", pageId);
      }}
    />
  );
}
