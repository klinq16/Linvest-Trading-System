export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  const token = process.env.RESEARCH_GENERATION_TOKEN;
  const api = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!token || !api)
    return Response.json(
      { detail: "Dịch vụ tạo nhận định chưa được cấu hình." },
      { status: 503 },
    );
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return Response.json(
      { detail: "Yêu cầu phải được gửi từ trang ứng dụng." },
      { status: 403 },
    );
  let body: { ticker: string; analysis_id: string };
  try {
    const raw = await request.text();
    if (raw.length > 1024) throw new Error();
    body = JSON.parse(raw);
    if (
      !/^[A-Z0-9]{2,12}$/.test(body.ticker) ||
      !/^[a-f0-9]{32}$/.test(body.analysis_id)
    )
      throw new Error();
  } catch {
    return Response.json(
      { detail: "Mã hoặc bản phân tích không hợp lệ." },
      { status: 400 },
    );
  }
  try {
    const upstream = await fetch(
      new URL(`/api/v1/stocks/${body.ticker}/research-commentary`, api),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ analysis_id: body.analysis_id }),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(110000),
      },
    );
    const data = await upstream.json();
    return Response.json(data, {
      status: upstream.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return Response.json(
      {
        detail:
          "Chưa nhận được kết quả. Hãy tải lại để kiểm tra lượt tạo đã lưu; hệ thống không tự gửi lại yêu cầu AI.",
      },
      { status: 502 },
    );
  }
}
