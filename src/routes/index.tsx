import { createFileRoute } from "@tanstack/react-router";
import { SquintPlaceholder } from "@/components/browsup/placeholder";

function HostedPage() {
  return <SquintPlaceholder />;
}

export const Route = createFileRoute("/")({
  component: HostedPage,
});
