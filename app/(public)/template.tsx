import React from "react";

export default function PublicTemplate({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex-1 flex flex-col w-full h-full animate-in fade-in duration-200">
      {children}
    </div>
  );
}
