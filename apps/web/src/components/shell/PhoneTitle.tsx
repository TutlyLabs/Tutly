/** The top bar names the page on a desktop, but has no room for it on a phone. */
export const PhoneTitle = ({ children }: { children: string }) => (
  <h1 className="mb-3 text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] md:hidden">
    {children}
  </h1>
);
