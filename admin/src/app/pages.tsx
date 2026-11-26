import { Card, Descriptions, Empty, Result, Space, Tag, Typography } from 'antd'
import { Navigate, useParams } from 'react-router'
import { hasPermission, useSession } from '../auth/session'
import { roleLabels } from '../auth/permissions'
import { sections } from './navigation'

/** Phase 1 dashboard: who is signed in and what they may do. Metrics arrive with Phase 5–6 (UI_MAPPING §5.1). */
export function DashboardPage() {
  const { admin } = useSession()
  if (!admin) {
    return null
  }

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Typography.Title level={3} style={{ margin: 0 }}>
        أهلاً، {admin.displayName}
      </Typography.Title>
      <Card title="الحساب والصلاحيات">
        <Descriptions column={1} bordered size="small">
          <Descriptions.Item label="البريد الإلكتروني">
            <span dir="ltr">{admin.email}</span>
          </Descriptions.Item>
          <Descriptions.Item label="الأدوار">
            {admin.roles.map(role => (
              <Tag key={role} color="green">
                {roleLabels[role] ?? role}
              </Tag>
            ))}
          </Descriptions.Item>
          <Descriptions.Item label="الصلاحيات">
            <Space wrap>
              {admin.permissions.map(permission => (
                <Tag key={permission} data-testid="permission-tag">
                  <span dir="ltr">{permission}</span>
                </Tag>
              ))}
            </Space>
          </Descriptions.Item>
        </Descriptions>
      </Card>
      <Card title="مؤشرات المنصة">
        <Empty description="تظهر مؤشرات المراجعة والبلاغات عند بناء وحدة المقاطع (المرحلة الخامسة)." />
      </Card>
    </Space>
  )
}

/**
 * A section whose admin screens are not designed or built yet. Opening it without its permission redirects to the
 * dashboard; the API would refuse the data anyway.
 */
export function PendingSectionPage() {
  const { section: key } = useParams()
  const { admin } = useSession()
  const section = sections.find(s => s.key === key)

  if (!section || (section.permission && !hasPermission(admin, section.permission))) {
    return <Navigate to="/" replace />
  }

  return (
    <Result
      status="info"
      title={section.label}
      subTitle={`هذا القسم يُبنى في المرحلة ${section.phase} بعد اعتماد تصاميم لوحة الإدارة.`}
    />
  )
}
