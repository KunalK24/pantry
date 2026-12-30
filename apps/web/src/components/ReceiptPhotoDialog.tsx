"use client";

import { receiptText } from "@pantry/shared/receipt";
import { useEffect, useRef, useState } from "react";

import DialogHeader from "@/components/DialogHeader";
import { useFilePreview } from "@/components/PhotoPicker";
import type { ShelfTone } from "@/components/Shelf";

const MAX_ZOOM = 4;

function Photo({ file, position, turns, zoom }: { file: File; position: number; turns: number; zoom: number }) {
  const preview = useFilePreview(file);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const isSideways = turns % 2 === 1;
  const shape = size ? size.width / size.height : 3 / 4;
  return (
    <li className="relative overflow-hidden rounded-xl bg-[#e9e4d8]" style={{ width: `${zoom * 100}%`, aspectRatio: isSideways ? 1 / shape : shape }}>
      {preview ? (
        <img alt={`Receipt photo ${position}`} className="absolute left-1/2 top-1/2 h-auto max-w-none"
          onLoad={({ currentTarget }) => setSize({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })}
          src={preview} style={{ width: `${isSideways ? shape * 100 : 100}%`, transform: `translate(-50%, -50%) rotate(${turns * 90}deg)` }} />
      ) : null}
    </li>
  );
}

/** The receipt photos again, large enough to read, while its lines are checked. They come from this device. */
export default function ReceiptPhotoDialog({ photos, tone, onClose }: { photos: { id: number; file: File }[]; tone: ShelfTone; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [zoom, setZoom] = useState(1);
  const [turns, setTurns] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (opener instanceof HTMLElement) { opener.focus(); }
    };
  }, []);

  return (
    <dialog aria-labelledby="receipt-photo-title" className="pantry-dialog pantry-dialog-wide pantry-dialog-scroll"
      onCancel={(event) => { event.preventDefault(); event.stopPropagation(); onClose(); }} ref={dialogRef}>
      <div className="flex h-[calc(100dvh-2rem)] flex-col">
        <DialogHeader closeLabel="Close photo" foods={[]} onClose={onClose} title={receiptText.photoTitle(photos.length)} titleId="receipt-photo-title" tone={tone} />
        <div aria-label="Zoom and rotate" className="flex shrink-0 flex-wrap gap-2 border-b border-[#e5e1d8] px-5 py-3 sm:px-7" role="group">
          <button className="pantry-button-secondary" disabled={zoom <= 1} onClick={() => setZoom((current) => current - 1)} type="button">Zoom out</button>
          <button className="pantry-button-secondary" disabled={zoom >= MAX_ZOOM} onClick={() => setZoom((current) => current + 1)} type="button">Zoom in</button>
          <button className="pantry-button-secondary" onClick={() => setTurns((current) => (current + 1) % 4)} type="button">Rotate</button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#35644f]" tabIndex={0}>
          <ol className="space-y-4">
            {photos.map(({ id, file }, index) => <Photo file={file} key={id} position={index + 1} turns={turns} zoom={zoom} />)}
          </ol>
        </div>
      </div>
    </dialog>
  );
}
