"use client";

import { receiptText } from "@pantry/shared/receipt";
import { useState } from "react";

import CreatePantryItemDialog from "@/components/CreatePantryItemDialog";
import ExtractionPantryDialog from "@/components/ExtractionPantryDialog";
import PantryLibrary from "@/components/PantryLibrary";
import ReceiptScanDialog from "@/components/ReceiptScanDialog";
import { ShelfHeader } from "@/components/Shelf";
import SignedInShell from "@/components/SignedInShell";
import StaplesDialog from "@/components/StaplesDialog";

export default function PantryPage() {
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [importRequest, setImportRequest] = useState(0);

  const [isScanning, setIsScanning] = useState(false);

  function refreshPantry() {
    setRefreshSignal((current) => current + 1);
  }

  return (
    <SignedInShell activeSection="pantry">
      <div className="pantry-page">
        <ShelfHeader
          actions={<>
            <CreatePantryItemDialog onPantryItemCreated={refreshPantry} />
            <button aria-haspopup="dialog" className="pantry-button-secondary" onClick={() => setIsScanning(true)} type="button">{receiptText.action}</button>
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
            onReceiptRequested={() => setIsScanning(true)}
            refreshSignal={refreshSignal}
          />
        </div>
        {isScanning ? <ReceiptScanDialog onClose={() => setIsScanning(false)} onSaved={refreshPantry} /> : null}
      </div>
    </SignedInShell>
  );
}
