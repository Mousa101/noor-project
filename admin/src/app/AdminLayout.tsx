import { LogoutOutlined } from '@ant-design/icons'
import { Button, Layout, Menu, Space, Tag, Typography } from 'antd'
import { Outlet, useLocation, useNavigate } from 'react-router'
import emblem from '../assets/noor-emblem.png'
import { adminAuth } from '../auth/authService'
import { roleLabels } from '../auth/permissions'
import { useSession } from '../auth/session'
import { visibleSections } from './navigation'
import { brand } from './theme'

/** Shell layout: side navigation filtered by the admin's permissions, header with identity and sign-out. */
export function AdminLayout() {
  const { admin } = useSession()
  const navigate = useNavigate()
  const location = useLocation()
  const items = visibleSections(admin?.permissions ?? [])
  const selected = items.find(s => s.path !== '/' && location.pathname.startsWith(s.path))?.key ?? 'dashboard'

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Sider width={248} breakpoint="lg" collapsedWidth={0}>
        <Space style={{ padding: 16 }}>
          <img src={emblem} alt="" width={36} height={36} style={{ borderRadius: 8 }} />
          <Typography.Text strong style={{ color: brand.gold, fontSize: 18 }}>
            نُور
          </Typography.Text>
        </Space>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selected]}
          aria-label="أقسام لوحة الإدارة"
          items={items.map(section => ({
            key: section.key,
            icon: section.icon,
            label: section.phase ? (
              <span>
                {section.label} <Tag style={{ marginInlineStart: 6 }}>{`المرحلة ${section.phase}`}</Tag>
              </span>
            ) : (
              section.label
            ),
            onClick: () => navigate(section.path),
          }))}
        />
      </Layout.Sider>
      <Layout>
        <Layout.Header
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: `1px solid ${brand.border}`, paddingInline: 24 }}>
          <Space>
            <Typography.Text strong data-testid="admin-name">
              {admin?.displayName}
            </Typography.Text>
            {admin?.roles.map(role => (
              <Tag key={role} color="green">
                {roleLabels[role] ?? role}
              </Tag>
            ))}
          </Space>
          <Button icon={<LogoutOutlined />} onClick={() => adminAuth.signOut().then(() => navigate('/login', { replace: true }))}>
            تسجيل الخروج
          </Button>
        </Layout.Header>
        <Layout.Content style={{ padding: 24 }}>
          <Outlet />
        </Layout.Content>
      </Layout>
    </Layout>
  )
}
