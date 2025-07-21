import SimpleTerrainMap from "@/components/simple-terrain-map"

export default function Home() {
  return (
    <main className="w-full h-screen">
      <SimpleTerrainMap showCollisions={false} />
    </main>
  )
}
