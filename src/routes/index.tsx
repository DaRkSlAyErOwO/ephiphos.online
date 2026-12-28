import { createFileRoute } from "@tanstack/react-router";
import { EphiphosScene } from "@/components/ephiphos-scene";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  return <EphiphosScene />;
}
