"use client";

import { useState } from "react";

import CreatePantryItemDialog from "@/components/CreatePantryItemDialog";
import ExtractionPantryDialog from "@/components/ExtractionPantryDialog";
import PantryLibrary from "@/components/PantryLibrary";
import { ShelfHeader } from "@/components/Shelf";
import SignedInShell from "@/components/SignedInShell";
import StaplesDialog from "@/components/StaplesDialog";

export default function PantryPage() {
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [importRequest, setImportRequest] = useState(0);

  function refreshPantry() {
    setRefreshSignal((current) => current + 1);
  }

  return (
    <SignedInShell activeSection="pantry">
      <div className="pantry-page">
        <ShelfHeader
          actions={<>
            <CreatePantryItemDialog onPantryItemCreated={refreshPantry} />
            <ExtractionPantryDialog onPantryItemsCreated={refreshPantry} openRequest={importRequest} />
            <StaplesDialog tone="pantry" />
          </>}
          title="Pantry"
          tone="pantry"
        />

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
