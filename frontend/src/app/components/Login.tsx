import { useState } from 'react';
import { Form, Input, Button, Card, message } from 'antd';
import { UserOutlined, LockOutlined } from '@ant-design/icons';
import { useNavigate, Link } from 'react-router';
import { authApi } from '../services/api';

export function Login() {
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);

  const handleLogin = async (values: { identifier: string; password: string }) => {
    setLoading(true);
    try {
      await authApi.login(values.identifier, values.password);
      localStorage.setItem('isAuthenticated', 'true');
      navigate('/dashboard');
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data
              ?.error
          : undefined;
      message.error(msg || 'Invalid email/username or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="h-screen flex items-center justify-center"
      style={{ background: '#f0f2f5' }}
    >
      <Card
        style={{
          width: 450,
          borderRadius: '8px',
          border: '1px solid #d9d9d9',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
        }}
      >
        <div className="text-center mb-8">
          <h1
            className="mb-2"
            style={{
              fontSize: '32px',
              fontWeight: 700,
              color: '#1890ff',
              letterSpacing: '1px',
            }}
          >
            Annot
          </h1>
          <p className="text-gray-500" style={{ fontSize: '14px' }}>
            Computer Vision Annotation Tool
          </p>
        </div>

        <Form form={form} layout="vertical" onFinish={handleLogin}>
          <Form.Item
            name="identifier"
            rules={[
              { required: true, message: 'Please enter your email or username' },
            ]}
          >
            <Input
              prefix={<UserOutlined style={{ color: '#8c8c8c' }} />}
              placeholder="Email or Username"
              size="large"
            />
          </Form.Item>

          <Form.Item
            name="password"
            rules={[{ required: true, message: 'Please enter your password' }]}
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: '#8c8c8c' }} />}
              placeholder="Password"
              size="large"
            />
          </Form.Item>

          <Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={loading}
              style={{ marginTop: '16px' }}
            >
              Sign In
            </Button>
          </Form.Item>
        </Form>

        <div className="text-center" style={{ fontSize: '14px' }}>
          Don&apos;t have an account?{' '}
          <Link to="/signup" className="text-blue-600 font-medium">
            Sign Up
          </Link>
        </div>
      </Card>
    </div>
  );
}
