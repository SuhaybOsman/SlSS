import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { requireStaffPage } from "@/server/auth/guard";
import { listCategories } from "@/server/services/admin";
import { CategoryControls } from "./controls";

export const metadata = { title: "Scam categories" };

export default async function CategoriesPage() {
  const actor = await requireStaffPage("category.manage");
  const rows = await listCategories(actor);
  return (
    <>
      <PageHeader
        title="Scam categories"
        lead="9 families, 31 categories. Keywords drive the category suggestion shown to officers (decision support only)."
      />
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Code</Th>
              <Th>Name</Th>
              <Th>Keywords</Th>
              <Th>Active</Th>
              <Th>Edit</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.code}>
                <Td className="font-mono text-xs">
                  {c.family} · {c.code}
                  {c.sensitive ? (
                    <Badge tone="danger" className="ml-1">
                      F7
                    </Badge>
                  ) : null}
                </Td>
                <Td>
                  <p className="text-sm">{c.name_en}</p>
                  <p className="text-xs text-muted">{c.name_so}</p>
                </Td>
                <Td className="max-w-sm">
                  <span className="flex flex-wrap gap-1">
                    {c.keywords.map((k) => (
                      <Badge key={k}>{k}</Badge>
                    ))}
                  </span>
                </Td>
                <Td>
                  <Badge tone={c.is_active ? "ok" : "neutral"}>{c.is_active ? "active" : "inactive"}</Badge>
                </Td>
                <Td className="w-64">
                  <CategoryControls code={c.code} active={c.is_active} />
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
