import { createFileRoute } from "@tanstack/react-router";
import { BrowsUpPlaceholder } from "@/components/browsup/placeholder";

function HostedPage() {
  return <BrowsUpPlaceholder />;
}

export const Route = createFileRoute("/")({
  component: HostedPage,
});
