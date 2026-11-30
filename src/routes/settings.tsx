import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "@/components/invoice/pages";
export const Route = createFileRoute("/settings")({ component: SettingsPage });
