import { Empty } from "antd";
import Title from "antd/es/typography/Title";
import Text from "antd/es/typography/Text";

interface PlaceholderPageProps {
  title: string;
  description?: string;
}

export function PlaceholderPage({ title, description }: PlaceholderPageProps) {
  return (
    <div style={{ display: "grid", minHeight: 400, placeItems: "center" }}>
      <Empty
        description={
          <div style={{ textAlign: "center" }}>
            <Title level={4} style={{ marginBottom: 8 }}>
              {title}
            </Title>
            <Text type="secondary">
              {description ?? "This section is under construction. Coming soon."}
            </Text>
          </div>
        }
      />
    </div>
  );
}
