import { LockOutlined, MailOutlined, SafetyOutlined } from '@ant-design/icons'
import { Alert, Button, Card, Form, Input, QRCode, Space, Steps, Typography } from 'antd'
import { useState } from 'react'
import { Navigate } from 'react-router'
import emblem from '../assets/noor-emblem.png'
import { brand } from '../app/theme'
import { AdminAuthError, type MfaSetup, adminAuth } from './authService'
import { useSession } from './session'

const errorMessages: Record<string, string> = {
  'auth.invalid_credentials': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  'auth.locked_out': 'محاولات كثيرة غير ناجحة. حاول مرة أخرى بعد ١٥ دقيقة.',
  'auth.invalid_mfa_code': 'رمز التحقق غير صحيح.',
  'auth.invalid_mfa_token': 'انتهت مهلة خطوة الدخول. ابدأ من جديد.',
  'auth.mfa_already_enabled': 'المصادقة الثنائية مفعّلة مسبقاً. ابدأ الدخول من جديد.',
  rate_limited: 'طلبات كثيرة. حاول مرة أخرى بعد قليل.',
  network: 'تعذّر الاتصال بالخادم.',
  unknown: 'حدث خطأ غير متوقع.',
}

const messageFor = (error: unknown) =>
  errorMessages[error instanceof AdminAuthError ? error.code : 'unknown'] ?? errorMessages.unknown

type Step =
  | { kind: 'password' }
  | { kind: 'setup'; mfaToken: string; setup: MfaSetup }
  | { kind: 'verify'; mfaToken: string }

/**
 * Admin sign-in: password, then a mandatory authenticator code (ADR-018, D-06). On the first sign-in the admin
 * enrols an authenticator app by scanning the QR code. There is no approved admin design yet (UI_MAPPING §5.1),
 * so this uses plain Ant Design components with the brand tokens.
 */
export function LoginPage() {
  const { status } = useSession()
  const [step, setStep] = useState<Step>({ kind: 'password' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (status === 'signedIn') {
    return <Navigate to="/" replace />
  }

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(messageFor(e))
      if (e instanceof AdminAuthError && (e.code === 'auth.invalid_mfa_token' || e.code === 'auth.mfa_already_enabled')) {
        setStep({ kind: 'password' })
      }
    } finally {
      setBusy(false)
    }
  }

  const onPassword = (values: { email: string; password: string }) =>
    run(async () => {
      const result = await adminAuth.signInWithPassword(values.email.trim(), values.password)
      if (result.stage === 'setup') {
        setStep({ kind: 'setup', mfaToken: result.mfaToken, setup: await adminAuth.startAuthenticatorSetup(result.mfaToken) })
      } else {
        setStep({ kind: 'verify', mfaToken: result.mfaToken })
      }
    })

  const onCode = (values: { code: string }) =>
    run(async () => {
      if (step.kind !== 'password') {
        await adminAuth.verifyCode(step.mfaToken, values.code.trim())
      }
    })

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: brand.canvas, padding: 24 }}>
      <Card style={{ width: '100%', maxWidth: 440 }}>
        <Space direction="vertical" size="large" style={{ width: '100%' }}>
          <Space direction="vertical" align="center" style={{ width: '100%' }}>
            <img src={emblem} alt="" width={72} height={72} style={{ borderRadius: 16 }} />
            <Typography.Title level={3} style={{ margin: 0 }}>
              لوحة إدارة نُور
            </Typography.Title>
          </Space>

          <Steps
            size="small"
            current={step.kind === 'password' ? 0 : 1}
            items={[{ title: 'كلمة المرور' }, { title: 'التحقق الثنائي' }]}
          />

          {error && <Alert type="error" showIcon message={error} role="alert" />}

          {step.kind === 'password' && (
            <Form layout="vertical" onFinish={onPassword} requiredMark={false} disabled={busy}>
              <Form.Item
                name="email"
                label="البريد الإلكتروني"
                rules={[{ required: true, type: 'email', message: 'أدخل بريداً إلكترونياً صحيحاً.' }]}>
                <Input prefix={<MailOutlined />} autoComplete="username" dir="ltr" />
              </Form.Item>
              <Form.Item name="password" label="كلمة المرور" rules={[{ required: true, message: 'أدخل كلمة المرور.' }]}>
                <Input.Password prefix={<LockOutlined />} autoComplete="current-password" dir="ltr" />
              </Form.Item>
              <Button type="primary" htmlType="submit" block loading={busy}>
                متابعة
              </Button>
            </Form>
          )}

          {step.kind === 'setup' && (
            <Space direction="vertical" align="center" style={{ width: '100%' }}>
              <Typography.Paragraph>
                امسح الرمز بتطبيق المصادقة (مثل Google Authenticator أو Microsoft Authenticator)، ثم أدخل الرمز المكوّن من ٦ أرقام.
              </Typography.Paragraph>
              <QRCode value={step.setup.authenticatorUri} aria-label="رمز إعداد تطبيق المصادقة" />
              <Typography.Text type="secondary">أو أدخل المفتاح يدوياً:</Typography.Text>
              <Typography.Text code copyable dir="ltr" data-testid="mfa-shared-key">
                {step.setup.sharedKey}
              </Typography.Text>
            </Space>
          )}

          {step.kind !== 'password' && (
            <Form layout="vertical" onFinish={onCode} requiredMark={false} disabled={busy}>
              <Form.Item
                name="code"
                label="رمز التحقق"
                rules={[{ required: true, pattern: /^\d{6}$/, message: 'أدخل الرمز المكوّن من ٦ أرقام.' }]}>
                <Input
                  prefix={<SafetyOutlined />}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  dir="ltr"
                  autoFocus
                />
              </Form.Item>
              <Button type="primary" htmlType="submit" block loading={busy}>
                تسجيل الدخول
              </Button>
            </Form>
          )}
        </Space>
      </Card>
    </div>
  )
}
