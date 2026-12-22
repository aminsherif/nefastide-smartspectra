import { createFileRoute } from "@tanstack/react-router";
import { NefasTide } from "@/components/nefastide/nefas-tide";

function HostedSample() {
  return <NefasTide hosted />;
}

export const Route = createFileRoute("/")({
  component: HostedSample,
});
