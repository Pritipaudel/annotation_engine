import { useState, useEffect } from 'react';
import { Card, Input, Button, Select, Space, Dropdown } from 'antd';
import { PlusOutlined, MoreOutlined, SearchOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router';
import { projectsApi } from '../services/api';

const { Search } = Input;

const GRADIENTS = [
  'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
  'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
  'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
  'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
  'linear-gradient(135deg, #fa709a 0%, #fee140 100%)',
  'linear-gradient(135deg, #a18cd1 0%, #fbc2eb 100%)',
];

function formatDate(value: string | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString();
}

export function ProjectsDashboard() {
  const navigate = useNavigate();
  const [searchText, setSearchText] = useState('');
  const [projects, setProjects] = useState<any[]>([]);

  useEffect(() => {
    projectsApi.list(searchText).then(setProjects).catch(() => {});
  }, [searchText]);

  const menuItems = [
    { key: '1', label: 'Edit' },
    { key: '2', label: 'Delete' },
    { key: '3', label: 'Export' },
  ];

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="mb-6" style={{ fontSize: '28px', fontWeight: 600 }}>Projects</h1>
        <Space className="mb-6" size="middle" style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space size="middle">
            <Search
              placeholder="Search projects"
              prefix={<SearchOutlined />}
              style={{ width: 300 }}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            <Select
              placeholder="Sort by"
              style={{ width: 150 }}
              options={[
                { value: 'updated', label: 'Last updated' },
                { value: 'created', label: 'Date created' },
                { value: 'name', label: 'Name' },
              ]}
              defaultValue="updated"
            />
          </Space>
          <Button type="primary" icon={<PlusOutlined />} size="large" onClick={() => navigate('/dashboard/create-project')}>
            Create Project
          </Button>
        </Space>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {projects.map((project, idx) => (
          <Card
            key={project.project_id}
            hoverable
            style={{ borderRadius: '8px', border: '1px solid #d9d9d9' }}
            styles={{ body: { padding: 0 } }}
            onClick={() => navigate(`/dashboard/projects/${project.project_id}`)}
          >
            <div
              className="h-40 flex items-center justify-center"
              style={{ background: GRADIENTS[idx % GRADIENTS.length], borderRadius: '8px 8px 0 0' }}
            >
              <span style={{ fontSize: 32, fontWeight: 700, color: '#fff', opacity: 0.9 }}>
                {project.name?.charAt(0)?.toUpperCase() || 'P'}
              </span>
            </div>
            <div className="p-4">
              <div className="flex items-start justify-between mb-2">
                <h3 className="font-medium" style={{ fontSize: '16px' }}>{project.name}</h3>
                <Dropdown menu={{ items: menuItems }} trigger={['click']}>
                  <Button
                    type="text"
                    icon={<MoreOutlined />}
                    size="small"
                    onClick={(e) => e.stopPropagation()}
                  />
                </Dropdown>
              </div>
              <div className="text-gray-500" style={{ fontSize: '13px' }}>
                <div>{project.task_count ?? 0} tasks &middot; {project.labels?.length ?? 0} labels</div>
                <div>Created {formatDate(project.created_at)}</div>
              </div>
            </div>
          </Card>
        ))}

        {projects.length === 0 && (
          <div className="col-span-full text-center py-16" style={{ color: '#8c8c8c' }}>
            <p style={{ fontSize: 16 }}>No projects yet</p>
            <p style={{ fontSize: 13 }}>Create your first project to get started</p>
          </div>
        )}
      </div>
    </div>
  );
}
