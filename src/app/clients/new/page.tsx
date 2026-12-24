"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AddClientPage } from "@/components/clientData";

export default function NewClientPage() {
  return (
    <Suspense>
      <NewClient />
    </Suspense>
  );
}

function NewClient() {
  const params = useSearchParams();
  return <AddClientPage defaultProject={params.get("project") ?? ""} />;
}
