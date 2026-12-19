import { useLayoutEffect, useRef, type ReactNode } from 'react';

export function Heading({ children }: { children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => { heading.current?.focus(); }, []);
  return <h1 ref={heading} tabIndex={-1}>{children}</h1>;
}
