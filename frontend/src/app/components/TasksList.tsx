import { useState, useEffect } from 'react';
import { Card, Input, Button, Select, Space, Tag, Pagination } from 'antd';
import { PlusOutlined, SearchOutlined, FilterOutlined, MenuOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router';
import { tasksApi } from '../services/api';

const { Search } = Input;
const PAGE_SIZE = 10;

const TYPE_COLORS: Record<string, string> = {
  detection: 'blue',
  segmentation: 'purple',
  classification: 'green',
};

function formatDate(value: string | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString();
}

export function TasksList() {
  const navigate = useNavigate();
  const [searchText, setSearchText] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [tasks, setTasks] = useState<any[]>([]);

  useEffect(() => {
    tasksApi.list(searchText).then(setTasks).catch(() => {});
  }, [searchText]);

  useEffect(() => { setCurrentPage(1); }, [searchText]);

  const paged = tasks.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="mb-6" style={{ fontSize: '28px', fontWeight: 600 }}>Tasks</h1>
        <Space className="mb-6" size="middle" style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space size="middle">
            <Search
              placeholder="Search..."
              prefix={<SearchOutlined />}
              style={{ width: 300 }}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            <Select
              placeholder="Sort by"
              style={{ width: 150 }}
              options={[
                { value: 'id', label: 'ID' },
                { value: 'updated', label: 'Last updated' },
                { value: 'created', label: 'Date created' },
              ]}
              defaultValue="id"
            />
          </Space>
        </Space>
      </div>

      <div className="space-y-4">
        {paged.map((task) => (
          <Card
            key={task.task_id}
            hoverable
            style={{ borderRadius: '8px', border: '1px solid #d9d9d9' }}
            styles={{ body: { padding: '16px' } }}
          >
            <div className="flex items-center gap-4">
              <div
                className="w-32 h-24 flex-shrink-0 rounded flex items-center justify-center"
                style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', borderRadius: 6 }}
              >
                <span style={{ fontSize: 22, fontWeight: 700, color: '#fff' }}>
                  {task.name?.charAt(0)?.toUpperCase() || 'T'}
                </span>
              </div>

              <div className="flex-1 min-w-0">
                <div className="mb-1 flex items-center gap-2">
                  <span style={{ fontSize: '14px', fontWeight: 500 }}>{task.name}</span>
                  <Tag color={TYPE_COLORS[task.annotation_type] || 'default'}>
                    {task.annotation_type || 'detection'}
                  </Tag>
                </div>
                <div className="text-gray-500" style={{ fontSize: '13px' }}>
                  <div>{task.job_count ?? 0} jobs &middot; Subset: {task.subset || 'Train'}</div>
                  <div>Updated {formatDate(task.updated_at)}</div>
                </div>
              </div>

              <Button type="primary" onClick={() => navigate(`/dashboard/tasks/${task.task_id}`)}>
                Open
              </Button>
            </div>
          </Card>
        ))}

        {tasks.length === 0 && (
          <div className="text-center py-16" style={{ color: '#8c8c8c' }}>
            <p>No tasks found</p>
          </div>
        )}
      </div>

      {tasks.length > PAGE_SIZE && (
        <div className="mt-6 flex justify-center">
          <Pagination
            current={currentPage}
            total={tasks.length}
            pageSize={PAGE_SIZE}
            onChange={setCurrentPage}
            showSizeChanger={false}
          />
        </div>
      )}
    </div>
  );
}
