import { Fragment } from "react";

/** **굵게**, __밑줄__ 만 지원하는 아주 작은 마크업. 줄바꿈은 그대로. */
export function Rich({ text }: { text: string }) {
  const tokens = text.split(/(\*\*.+?\*\*|__.+?__|\^\{.+?\})/g);
  return (
    <>
      {tokens.map((t, i) => {
        if (t.startsWith("**") && t.endsWith("**")) return <b key={i}>{t.slice(2, -2)}</b>;
        if (t.startsWith("__") && t.endsWith("__"))
          return (
            <span key={i} className="underline decoration-2 underline-offset-4 font-bold">
              {t.slice(2, -2)}
            </span>
          );
        if (t.startsWith("^{") && t.endsWith("}"))
          return (
            <sup key={i} className="text-[0.72em] font-medium">
              {t.slice(2, -1)}
            </sup>
          );
        return <Fragment key={i}>{t}</Fragment>;
      })}
    </>
  );
}
