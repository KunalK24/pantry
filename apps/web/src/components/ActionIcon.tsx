type ActionIconProps = {
  action: "edit" | "delete" | "friends" | "add" | "subtract" | "up" | "down" | "note";
  className?: string;
};

export default function ActionIcon({ action, className }: ActionIconProps) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
    >
      {action === "add" ? (
        <path d="M12 5v14M5 12h14" />
      ) : action === "subtract" ? (
        <path d="M5 12h14" />
      ) : action === "up" ? (
        <path d="m6 15 6-6 6 6" />
      ) : action === "down" ? (
        <path d="m6 9 6 6 6-6" />
      ) : action === "note" ? (
        <path d="M5 4h14v10l-6 6H5ZM19 14h-6v6" />
      ) : action === "friends" ? (
        <>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
          <path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4" />
          <path d="M17.5 14a6.5 6.5 0 0 1 4 6" />
        </>
      ) : action === "edit" ? (
        <>
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5Z" />
        </>
      ) : (
        <>
          <path d="M3 6h18" />
          <path d="M8 6V4h8v2" />
          <path d="M19 6l-1 14H6L5 6" />
          <path d="M10 10v6M14 10v6" />
        </>
      )}
    </svg>
  );
}
