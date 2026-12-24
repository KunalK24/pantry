/** DRAFT ONLY: marks where a real capture goes. Remove this file once every capture is in place. */
export default function PendingCapture({ children, phone = false }: { children: string; phone?: boolean }) {
  return (
    <div className={`flex items-center justify-center bg-[#fbfaf6] p-4 text-center text-xs font-semibold text-[#526354] sm:text-sm ${phone ? "aspect-[9/19.5] rounded-[1.75rem]" : "aspect-[16/10]"}`}>
      Capture to come: {children}
    </div>
  );
}
