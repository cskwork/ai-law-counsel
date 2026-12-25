interface PhoneLinkProps {
  number: string;
  /** 번호 앞에 적는 기관 이름 */
  name?: string;
}

function PhoneIcon({ className }: { className: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
      <path strokeLinejoin="round" d="M5.6 2.2 3.5 2.6c-.6.1-1 .7-1 1.3.4 5 4.6 9.2 9.6 9.6.6 0 1.2-.4 1.3-1l.4-2.1-3-1.5-1.3 1.3c-1.5-.7-2.7-1.9-3.4-3.4l1.3-1.3-1.8-3.3Z" />
    </svg>
  );
}

// 전화 걸기: 글 속에서는 번호만, 안내에서는 기관 이름까지 담은 넓은 단추
export function PhoneLink({ number, name }: PhoneLinkProps) {
  if (name) {
    return (
      <a
        href={`tel:${number}`}
        aria-label={`${name} ${number} 전화 걸기`}
        className="flex min-h-[3.25rem] items-center gap-3 rounded-[4px] border border-sign bg-paper px-3.5 py-2 text-ink transition-colors hover:bg-paper-2"
      >
        <PhoneIcon className="h-5 w-5 shrink-0" />
        <span className="min-w-0 flex-1 text-sm leading-snug">{name}</span>
        <span className="tabular shrink-0 font-sign text-xl font-extrabold">{number}</span>
      </a>
    );
  }
  return (
    <a
      href={`tel:${number}`}
      aria-label={`${number} 전화 걸기`}
      className="tabular mx-0.5 inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-[4px] border border-sign bg-paper px-2.5 align-middle font-sign font-bold leading-none text-ink no-underline transition-colors hover:bg-paper-2 sm:min-h-8"
    >
      <PhoneIcon className="h-4 w-4 shrink-0" />
      {number}
    </a>
  );
}
