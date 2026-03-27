import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Button,
  Select,
  Space,
  Card,
  Input,
  InputNumber,
  Tag,
  message,
  Dropdown,
  Pagination,
  Tooltip,
  Modal,
} from 'antd';
import type { MenuProps } from 'antd';
import {
  ArrowLeftOutlined,
  EditOutlined,
  PlusOutlined,
  FilterOutlined,
  MenuOutlined,
  MoreOutlined,
  QuestionCircleOutlined,
  CalendarOutlined,
  BlockOutlined,
  ApartmentOutlined,
} from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router';
import { tasksApi, jobsApi, authApi } from '../services/api';

const PAGE_SIZE = 10;

function fmtDate(iso: string | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? String(iso)
    : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function daysSince(iso: string | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const days = Math.max(0, Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24)));
  return `${days} day${days === 1 ? '' : 's'}`;
}

export function TaskDetail() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [task, setTask] = useState<any>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [userOptions, setUserOptions] = useState<{ value: string; label: string }[]>([]);
  const [page, setPage] = useState(1);
  const [subsetDraft, setSubsetDraft] = useState('');
  const [issueDraft, setIssueDraft] = useState('');
  const [createJobOpen, setCreateJobOpen] = useState(false);
  const [newJobType, setNewJobType] = useState('ground_truth');
  const [newFrameSelMethod, setNewFrameSelMethod] = useState('random');
  const [newQuantity, setNewQuantity] = useState(5);
  const [newFrameCount, setNewFrameCount] = useState(1);
  const [newSeed, setNewSeed] = useState<number | undefined>(undefined);

  const reloadTask = useCallback(() => {
    if (!id) return;
    tasksApi.get(id).then(setTask).catch(() => {});
  }, [id]);

  const reloadJobs = useCallback(() => {
    if (!id) return;
    jobsApi.listForTask(id).then(setJobs).catch(() => {});
  }, [id]);

  useEffect(() => {
    reloadTask();
    reloadJobs();
  }, [reloadTask, reloadJobs]);

  useEffect(() => {
    if (task) {
      setSubsetDraft(task.subset || '');
      setIssueDraft(task.issue_tracker || '');
    }
  }, [task]);

  useEffect(() => {
    authApi.listUsersForAssign().then((users) => {
      setUserOptions(
        users.map((u) => ({ value: u.username, label: `${u.username} (${u.email})` })),
      );
    }).catch(() => {});
  }, []);

  const handlePatchTask = useCallback(
    async (patch: Record<string, unknown>) => {
      if (!id) return;
      try {
        await tasksApi.update(id, patch);
        message.success('Task updated');
        reloadTask();
      } catch {
        message.error('Update failed');
      }
    },
    [id, reloadTask],
  );

  const openCreateJobModal = () => {
    setNewJobType('ground_truth');
    setNewFrameSelMethod('random');
    setNewQuantity(5);
    setNewFrameCount(1);
    setNewSeed(undefined);
    setCreateJobOpen(true);
  };

  const submitCreateJob = async () => {
    if (!id) return;
    try {
      await jobsApi.create(id, {
        job_type: newJobType,
        frame_selection_method: newFrameSelMethod,
        quantity: newQuantity,
        frame_count: newFrameCount,
        seed: newSeed ?? null,
      });
      message.success('Job(s) created');
      setCreateJobOpen(false);
      reloadJobs();
    } catch {
      message.error('Failed to create job');
    }
  };

  const handleJobMenuAction = (key: string, job: { job_id: string; assignee?: string; start_frame?: number; stop_frame?: number }) => {
    if (key === 'open') {
      window.open(`${window.location.origin}/dashboard/jobs/${job.job_id}/annotate`, '_blank', 'noopener,noreferrer');
      return;
    }
    if (key === 'dup' && id) {
      jobsApi
        .create(id, {
          assignee: job.assignee || '',
          start_frame: job.start_frame ?? 0,
          stop_frame: job.stop_frame ?? 0,
        })
        .then(() => {
          message.success('Job duplicated');
          reloadJobs();
        })
        .catch(() => message.error('Duplicate failed'));
      return;
    }
    if (key === 'del') {
      Modal.confirm({
        title: 'Delete this job?',
        content: 'All annotation data for this job will be permanently removed.',
        okText: 'Delete',
        okType: 'danger',
        onOk: () =>
          jobsApi
            .delete(job.job_id)
            .then(() => {
              message.success('Job deleted');
              reloadJobs();
            })
            .catch(() => {
              message.error('Failed to delete job');
              throw new Error('delete failed');
            }),
      });
    }
  };

  const handleJobPatch = async (jobId: string, patch: Record<string, unknown>) => {
    try {
      await jobsApi.update(jobId, patch);
      reloadJobs();
    } catch {
      message.error('Failed to update job');
    }
  };

  const pagedJobs = useMemo(
    () => jobs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [jobs, page],
  );

  const jobMenuItems: MenuProps['items'] = [
    { key: 'open', label: 'Open in new tab' },
    { key: 'dup', label: 'Duplicate' },
    { type: 'divider' },
    { key: 'del', label: 'Delete', danger: true },
  ];

  return (
    <div className="p-8" style={{ background: '#f5f5f5', minHeight: '100%' }}>
      <Button
        type="text"
        icon={<ArrowLeftOutlined />}
        onClick={() => navigate(`/dashboard/projects/${task?.project_id || ''}`)}
        className="mb-4"
      >
        Back to project
      </Button>

      {/* Task header card — CVAT-style */}
      <Card
        style={{ borderRadius: 8, marginBottom: 24 }}
        styles={{ body: { padding: 24 } }}
      >
        <div className="flex flex-wrap gap-6">
          <div
            className="w-36 h-36 shrink-0 rounded overflow-hidden flex items-center justify-center"
            style={{
              background: 'linear-gradient(135deg, #2d3748 0%, #1a202c 100%)',
            }}
          >
            <span style={{ fontSize: 48, fontWeight: 700, color: '#fff', opacity: 0.9 }}>
              {task?.name?.charAt(0)?.toUpperCase() || 'T'}
            </span>
          </div>

          <div className="flex-1 min-w-[240px] space-y-3">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 style={{ fontSize: 28, fontWeight: 600, margin: 0 }}>
                {task?.name || 'Task'}
              </h1>
              <EditOutlined style={{ color: '#8c8c8c', cursor: 'pointer' }} />
              {task?.annotation_type && (
                <Tag color={task.annotation_type === 'segmentation' ? 'purple' : task.annotation_type === 'classification' ? 'green' : 'blue'}>
                  {task.annotation_type}
                </Tag>
              )}
            </div>
            <div style={{ fontSize: 14, color: '#595959' }}>
              Task #{id?.slice(-8)}{' '}
              {task?.created_by_username || task?.created_by
                ? `Created by ${task.created_by_username || task.created_by}`
                : ''}
              {task?.created_at && ` on ${fmtDate(task.created_at)}`}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span style={{ fontWeight: 500, color: '#262626' }}>Issue Tracker</span>
              <EditOutlined style={{ color: '#8c8c8c', cursor: 'pointer', fontSize: 14 }} />
              <Input
                placeholder="https://..."
                value={issueDraft}
                onChange={(e) => setIssueDraft(e.target.value)}
                onBlur={() => {
                  if (issueDraft !== (task?.issue_tracker || '')) {
                    handlePatchTask({ issue_tracker: issueDraft });
                  }
                }}
                style={{ maxWidth: 420 }}
                size="small"
              />
            </div>
            <div className="flex items-center gap-2">
              <span style={{ fontWeight: 500 }}>Subset:</span>
              <Select
                placeholder="Input subset"
                style={{ width: 200 }}
                size="small"
                value={subsetDraft || 'Train'}
                options={[
                  { value: 'Train', label: 'Train' },
                  { value: 'Validation', label: 'Validation' },
                  { value: 'Test', label: 'Test' },
                ]}
                onChange={(v) => {
                  setSubsetDraft(v);
                  if (v !== task?.subset) handlePatchTask({ subset: v });
                }}
              />
            </div>
          </div>

          <div className="shrink-0" style={{ minWidth: 220 }}>
            <div style={{ fontSize: 13, color: '#8c8c8c', marginBottom: 6 }}>Assigned to</div>
            <Select
              showSearch
              allowClear
              placeholder="Select a user"
              style={{ width: '100%' }}
              optionFilterProp="label"
              value={task?.assignee || undefined}
              options={userOptions}
              onChange={(username) => handlePatchTask({ assignee: username || '' })}
            />
          </div>
        </div>
      </Card>

      {/* Jobs */}
      <Card style={{ borderRadius: 8 }} styles={{ body: { padding: 20 } }}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <h2 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>Jobs</h2>
          <Space wrap>
            <Button icon={<MenuOutlined />}>Sort by</Button>
            <Button icon={<FilterOutlined />}>Quick filters</Button>
            <Button icon={<FilterOutlined />}>Filter</Button>
            <Button type="text">Clear filters</Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreateJobModal} />
          </Space>
        </div>

        <div className="space-y-3">
          {pagedJobs.map((job, idx) => {
            const jobNumber = (page - 1) * PAGE_SIZE + idx + 1;
            const frameSpan = job.stop_frame - job.start_frame + 1;
            const totalFrames = Math.max(task?.frame_count || 0, 1);
            const pct = Math.round((frameSpan / totalFrames) * 100);
            const createdDate = new Date(job.created_at);
            const durationMs = Date.now() - createdDate.getTime();
            const durationSec = Math.floor(durationMs / 1000);
            let durationStr = 'a few seconds';
            if (durationSec > 86400) durationStr = `${Math.floor(durationSec / 86400)} day(s)`;
            else if (durationSec > 3600) durationStr = `${Math.floor(durationSec / 3600)} hour(s)`;
            else if (durationSec > 60) durationStr = `${Math.floor(durationSec / 60)} minute(s)`;
            return (
              <div
                key={job.job_id}
                className="flex flex-wrap items-stretch gap-4 p-4 bg-white border rounded-lg"
                style={{ borderColor: '#e8e8e8' }}
              >
                <div className="flex-1 min-w-[200px]">
                  <div className="flex items-center gap-1 mb-1">
                    <button
                      type="button"
                      className="text-base font-medium bg-transparent border-0 cursor-pointer p-0"
                      style={{ color: '#1890ff' }}
                      onClick={() => navigate(`/dashboard/jobs/${job.job_id}/annotate`)}
                    >
                      Job #{jobNumber}
                    </button>
                    <Tooltip title="Open annotation workbench">
                      <QuestionCircleOutlined style={{ color: '#bfbfbf', fontSize: 12 }} />
                    </Tooltip>
                  </div>
                  <div style={{ fontSize: 13, color: '#8c8c8c' }}>
                    <div>Created: {fmtDate(job.created_at)}</div>
                    <div>Updated: {fmtDate(job.updated_at)}</div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 items-end">
                  <div>
                    <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>Assignee:</div>
                    <Select
                      showSearch
                      allowClear
                      placeholder="Select a user"
                      style={{ width: 160 }}
                      optionFilterProp="label"
                      value={job.assignee || undefined}
                      options={userOptions}
                      onChange={(u) => handleJobPatch(job.job_id, { assignee: u || '' })}
                    />
                  </div>
                  <div>
                    <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>Stage:</div>
                    <Select
                      style={{ width: 140 }}
                      value={job.stage}
                      options={[
                        { value: 'annotation', label: 'annotation' },
                        { value: 'validation', label: 'validation' },
                        { value: 'acceptance', label: 'acceptance' },
                      ]}
                      onChange={(v) => handleJobPatch(job.job_id, { stage: v })}
                    />
                  </div>
                  <div>
                    <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>State:</div>
                    <Select
                      style={{ width: 140 }}
                      value={job.state}
                      options={[
                        { value: 'new', label: 'new' },
                        { value: 'in_progress', label: 'in progress' },
                        { value: 'completed', label: 'completed' },
                        { value: 'rejected', label: 'rejected' },
                      ]}
                      onChange={(v) => handleJobPatch(job.job_id, { state: v })}
                    />
                  </div>
                </div>

                <div
                  className="flex flex-col justify-center gap-1 shrink-0 text-right"
                  style={{ fontSize: 13, color: '#595959', minWidth: 180 }}
                >
                  <div>
                    <CalendarOutlined className="mr-2" />
                    Duration: {durationStr}
                  </div>
                  <div>
                    <BlockOutlined className="mr-2" />
                    Frame count: {frameSpan} ({pct}%)
                  </div>
                  <div>
                    <ApartmentOutlined className="mr-2" />
                    Frame range: {job.start_frame}-{job.stop_frame}
                  </div>
                </div>

                <div className="flex items-center">
                  <Dropdown
                    menu={{
                      items: jobMenuItems,
                      onClick: ({ key }) => handleJobMenuAction(String(key), job),
                    }}
                    trigger={['click']}
                  >
                    <Button type="text" icon={<MoreOutlined />} />
                  </Dropdown>
                </div>
              </div>
            );
          })}

          {jobs.length === 0 && (
            <div className="text-center py-12" style={{ color: '#8c8c8c' }}>
              No jobs yet. Use + to create one.
            </div>
          )}
        </div>

        {jobs.length > PAGE_SIZE && (
          <div className="flex justify-center mt-6">
            <Pagination
              current={page}
              total={jobs.length}
              pageSize={PAGE_SIZE}
              onChange={setPage}
              showSizeChanger={false}
            />
          </div>
        )}
      </Card>

      <Modal
        title={null}
        open={createJobOpen}
        onCancel={() => setCreateJobOpen(false)}
        footer={null}
        destroyOnClose
        width={560}
        styles={{ body: { padding: 0 } }}
      >
        <div style={{ background: '#fafafa', padding: '32px 40px' }}>
          <h2 style={{ fontSize: 28, fontWeight: 400, color: '#333', textAlign: 'center', marginBottom: 32, marginTop: 0 }}>
            Add a new job
          </h2>
          <div
            style={{
              background: '#fff',
              borderRadius: 8,
              padding: '28px 32px',
              boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
            }}
          >
            <div style={{ marginBottom: 20 }}>
              <div style={{ marginBottom: 6 }}>
                <span style={{ color: '#ff4d4f' }}>* </span>
                <span style={{ fontWeight: 500, color: '#333' }}>Job type</span>
              </div>
              <Select
                style={{ width: '100%' }}
                value={newJobType}
                onChange={setNewJobType}
                options={[
                  { value: 'ground_truth', label: 'Ground truth' },
                  { value: 'consensus', label: 'Consensus' },
                ]}
              />
            </div>
            <div style={{ marginBottom: 20 }}>
              <div style={{ marginBottom: 6 }}>
                <span style={{ color: '#ff4d4f' }}>* </span>
                <span style={{ fontWeight: 500, color: '#333' }}>Frame selection method</span>
              </div>
              <Select
                style={{ width: '100%' }}
                value={newFrameSelMethod}
                onChange={setNewFrameSelMethod}
                options={[
                  { value: 'random', label: 'Random' },
                  { value: 'random_per_job', label: 'Random per job' },
                ]}
              />
            </div>
            <div className="flex gap-4" style={{ marginBottom: 20 }}>
              <div style={{ flex: 1 }}>
                <div style={{ marginBottom: 6 }}>
                  <span style={{ color: '#ff4d4f' }}>* </span>
                  <span style={{ fontWeight: 500, color: '#333' }}>Quantity</span>
                  {' '}
                  <Tooltip title="Number of jobs to create">
                    <QuestionCircleOutlined style={{ color: '#bfbfbf', fontSize: 13 }} />
                  </Tooltip>
                </div>
                <InputNumber
                  min={1}
                  style={{ width: '100%' }}
                  value={newQuantity}
                  onChange={(v) => setNewQuantity(Number(v) || 1)}
                />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ marginBottom: 6 }}>
                  <span style={{ color: '#ff4d4f' }}>* </span>
                  <span style={{ fontWeight: 500, color: '#333' }}>Frame count</span>
                  {' '}
                  <Tooltip title="Number of frames per job">
                    <QuestionCircleOutlined style={{ color: '#bfbfbf', fontSize: 13 }} />
                  </Tooltip>
                </div>
                <InputNumber
                  min={1}
                  style={{ width: '100%' }}
                  value={newFrameCount}
                  onChange={(v) => setNewFrameCount(Number(v) || 1)}
                />
              </div>
            </div>
            <div style={{ marginBottom: 24 }}>
              <div style={{ marginBottom: 6 }}>
                <span style={{ fontWeight: 500, color: '#333' }}>Seed</span>
              </div>
              <InputNumber
                style={{ width: '50%' }}
                value={newSeed}
                onChange={(v) => setNewSeed(v != null ? Number(v) : undefined)}
                placeholder="Optional"
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button type="primary" size="large" onClick={submitCreateJob}>
                Submit
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
