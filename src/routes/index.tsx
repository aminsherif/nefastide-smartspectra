import { createFileRoute } from "@tanstack/react-router";
import { KindibPlaceholder } from "@/components/kindib/placeholder";

function HostedPage() {
  return <KindibPlaceholder />;
}

export const Route = createFileRoute("/")({
  component: HostedPage,
});
