"use client";

import { useState } from "react";

import CreatePantryItemDialog from "@/components/CreatePantryItemDialog";
import ExtractionPantryDialog from "@/components/ExtractionPantryDialog";
import PantryLibrary from "@/components/PantryLibrary";
import SignedInShell from "@/components/SignedInShell";

export default function PantryPage() {
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [importRequest, setImportRequest] = useState(0);

  function refreshPantry() {
    setRefreshSignal((current) => current + 1);
  }

  return (
    <SignedInShell activeSection="pantry">
      <div className="pantry-page">
        <header className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <div>
            <h1 className="pantry-page-title">
              Pantry
            </h1>
          </div>

          <div className="flex flex-wrap gap-3 lg:justify-end">
            <ExtractionPantryDialog onPantryItemsCreated={refreshPantry} openRequest={importRequest} />
            <CreatePantryItemDialog onPantryItemCreated={refreshPantry} />
          </div>
        </header>

        <div className="pantry-page-content">
          <PantryLibrary
            onImportRequested={() => setImportRequest((current) => current + 1)}
            onPantryItemCreated={refreshPantry}
            refreshSignal={refreshSignal}
          />
        </div>
      </div>
    </SignedInShell>
  );
}
