import { Suspense } from "react";
import Explorer from "@/features/stocks/explorer";
export default function Page() {
  return (
    <Suspense fallback={<p>Đang mở danh mục…</p>}>
      <Explorer />
    </Suspense>
  );
}
