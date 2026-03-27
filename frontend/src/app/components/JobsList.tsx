import { useState, useEffect } from 'react';
import { Card, Input, Space, Switch, Dropdown, Button } from 'antd';
import type { MenuProps } from 'antd';
import { SearchOutlined, MoreOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router';
import { jobsApi, authApi } from '../services/api';

const { Search } = Input;

export function JobsList() {
  const navigate = useNavigate();
  const [searchText, setSearchText] = useState('');
  const [jobs, setJobs] = useState<any[]>([]);
  const [myJobsOnly, setMyJobsOnly] = useState(false);
  const [myUsername, setMyUsername] = useState('');

  useEffect(() => {
    authApi.me().then((m: { username?: string }) => setMyUsername(m.username || '')).catch(() => {});
  }, []);

  useEffect(() => {
    const assignee = myJobsOnly && myUsername ? myUsername : '';
    jobsApi.list(searchText, assignee).then(setJobs).catch(() => {});
  }, [searchText, myJobsOnly, myUsername]);

  const menuItems: MenuProps['items'] = [
    { key: 'open', label: 'Open in new tab' },
    { key: 'dup', label: 'Duplicate' },
  ];

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="mb-6" style={{ fontSize: '28px', fontWeight: 600 }}>Jobs</h1>
        <Space className="mb-6" size="middle" style={{ width: '100%', justifyContent: 'space-between' }} wrap>
          <Space size="middle" wrap>
            <Search
              placeholder="Search ..."
              prefix={<SearchOutlined />}
              style={{ width: 300 }}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              enterButton
            />
            <Space>
              <span style={{ fontSize: 13, color: '#595959' }}>My jobs only</span>
              <Switch checked={myJobsOnly} onChange={setMyJobsOnly} />
            </Space>
          </Space>
        </Space>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {jobs.map((job) => {
          const frameSpan = (job.stop_frame ?? 0) - (job.start_frame ?? 0) + 1;
          const shortId = job.job_id?.slice(-6) || job.job_id;
          return (
            <Card
              key={job.job_id}
              hoverable
              style={{
                borderRadius: '12px',
                border: '1px solid #e8e8e8',
                overflow: 'hidden',
              }}
              styles={{ body: { padding: 0 } }}
            >
              {/* Thumbnail / gradient header */}
              <div
                className="relative overflow-hidden shrink-0 cursor-pointer"
                style={{
                  height: 140,
                  background: 'linear-gradient(135deg, #f0f5ff 0%, #e6f4ff 100%)',
                  borderBottom: '1px solid #f0f0f0',
                }}
                onClick={() => navigate(`/dashboard/jobs/${job.job_id}/annotate`)}
              >
                <div className="p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <div style={{ background: '#ffffff', color: '#1677ff', padding: '2px 8px', borderRadius: '4px', fontSize: '13px', fontWeight: 600, boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                      ID: {job.job_id?.slice(-6)}
                    </div>
                    <div className="ml-auto" style={{ background: '#ffffff', padding: '2px 8px', borderRadius: '4px', fontSize: '12px', color: '#595959', fontWeight: 500, boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                      2D
                    </div>
                  </div>
                  {job.project_name && job.task_name && (
                    <div style={{ background: 'rgba(255,255,255,0.7)', padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: 500, color: '#262626', marginTop: '40px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {job.project_name} / {job.task_name}
                    </div>
                  )}
                </div>
              </div>

              {/* Info area */}
              <div className="px-4 py-3">
                <div style={{ fontSize: 14, marginBottom: 4 }}>
                  <span style={{ color: '#595959' }}>Stage and state: </span>
                  <span style={{ fontWeight: 600, color: '#1677ff' }}>
                    {job.stage} {(job.state || '').replace(/_/g, ' ')}
                  </span>
                </div>
                <div style={{ fontSize: 14, marginBottom: 4 }}>
                  <span style={{ color: '#595959' }}>Frames: </span>
                  <span style={{ fontWeight: 600, color: '#1677ff' }}>{frameSpan}</span>
                </div>
                <div className="flex items-center justify-between">
                  <div style={{ fontSize: 14 }}>
                    <span style={{ color: '#595959' }}>Assignee: </span>
                    <span style={{ fontWeight: 500 }}>{job.assignee || ''}</span>
                  </div>
                  <Dropdown
                    menu={{
                      items: menuItems,
                      onClick: ({ key }) => {
                        if (key === 'open') {
                          window.open(
                            `${window.location.origin}/dashboard/jobs/${job.job_id}/annotate`,
                            '_blank',
                            'noopener,noreferrer',
                          );
                        }
                      },
                    }}
                    trigger={['click']}
                  >
                    <Button
                      type="text"
                      icon={<MoreOutlined />}
                      onClick={(e) => e.stopPropagation()}
                      style={{ padding: 4 }}
                    />
                  </Dropdown>
                </div>
              </div>
            </Card>
          );
        })}

        {jobs.length === 0 && (
          <div className="col-span-full text-center py-16" style={{ color: '#8c8c8c' }}>
            <p>No jobs found</p>
          </div>
        )}
      </div>
    </div>
  );
}
