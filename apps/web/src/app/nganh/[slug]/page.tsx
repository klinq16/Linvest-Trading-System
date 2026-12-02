import SectorDetail from "@/features/sectors/sector-detail";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <SectorDetail key={slug} slug={slug} />;
}
