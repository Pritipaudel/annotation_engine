import { Layout as AntLayout, Menu, Avatar, Space } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import { Outlet, useNavigate, useLocation } from 'react-router';

const { Header, Content } = AntLayout;

export function Layout() {
  const navigate = useNavigate();
  const location = useLocation();

  const menuItems = [
    { key: 'projects', label: 'Projects' },
    { key: 'tasks', label: 'Tasks' },
    { key: 'jobs', label: 'Jobs' },
    { key: 'export', label: 'Export' },
    { key: 'models', label: 'Models' },
  ];

  const getSelectedKey = () => {
    if (location.pathname === '/dashboard' || location.pathname.includes('/projects') || location.pathname.includes('/create-project')) {
      return 'projects';
    } else if (location.pathname.includes('/tasks')) {
      return 'tasks';
    } else if (location.pathname.includes('/export')) {
      return 'export';
    } else if (location.pathname.includes('/jobs')) {
      return 'jobs';
    } else if (location.pathname.includes('/models')) {
      return 'models';
    }
    return '';
  };

  const handleMenuClick = (e: { key: string }) => {
    if (e.key === 'projects') {
      navigate('/dashboard');
    } else if (e.key === 'tasks') {
      navigate('/dashboard/tasks');
    } else if (e.key === 'jobs') {
      navigate('/dashboard/jobs');
    } else if (e.key === 'export') {
      navigate('/dashboard/export');
    } else if (e.key === 'models') {
      navigate('/dashboard/models');
    }
  };

  return (
    <AntLayout className="min-h-screen">
      <Header className="flex items-center justify-between px-6" style={{ background: '#001529' }}>
        <div className="flex items-center gap-8">
          <div
            className="text-white font-bold tracking-wider cursor-pointer"
            style={{ fontSize: '20px' }}
            onClick={() => navigate('/dashboard')}
          >
            Annot
          </div>
          <Menu
            theme="dark"
            mode="horizontal"
            selectedKeys={[getSelectedKey()]}
            items={menuItems}
            onClick={handleMenuClick}
            style={{ background: 'transparent', border: 'none', minWidth: '500px' }}
          />
        </div>
        <Space size="large">
          <Space>
            <Avatar style={{ backgroundColor: '#1890ff' }} icon={<UserOutlined />} />
            <span className="text-white">wiseyak</span>
          </Space>
        </Space>
      </Header>
      <Content style={{ background: '#f0f2f5', minHeight: 'calc(100vh - 64px)' }}>
        <Outlet />
      </Content>
    </AntLayout>
  );
}