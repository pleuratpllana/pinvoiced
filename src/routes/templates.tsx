import { createFileRoute } from "@tanstack/react-router";
import { TemplatesPage } from "@/components/invoice/pages";
export const Route = createFileRoute("/templates")({ component: TemplatesPage });
