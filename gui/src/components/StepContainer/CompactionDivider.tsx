export default function CompactionDivider() {
  return (
    <div className="mx-1.5 my-5">
      <div className="flex items-center">
        <div className="border-border flex-1 border-t border-solid"></div>
        <span className="text-description mx-3 text-xs">
          Previous Conversation Compacted
        </span>
        <div className="border-border flex-1 border-t border-solid"></div>
      </div>
    </div>
  );
}
