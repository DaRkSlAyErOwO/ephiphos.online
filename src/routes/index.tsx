import { createFileRoute } from "@tanstack/react-router";
import { EphiphosApp } from "@/components/ephiphos-app";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  return <EphiphosApp />;
}
