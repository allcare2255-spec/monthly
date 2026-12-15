"use client";

import { useEffect } from "react";

/** 학생 화면이 2단일 때만 Shell 폭 제한을 넓힌다 (globals.css 의 body.wide-page) */
export function WidePage() {
  useEffect(() => {
    document.body.classList.add("wide-page");
    return () => document.body.classList.remove("wide-page");
  }, []);
  return null;
}
