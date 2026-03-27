import { useState, useEffect, useCallback } from 'react';
import { Card, Input, Button, Select, Space, Tag, message, Radio } from 'antd';
import {
  SearchOutlined,
  DownloadOutlined,
  ExportOutlined,
  FileTextOutlined,
  FileImageOutlined,
  LoadingOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  PlayCircleOutlined,
  FileZipOutlined,
} from '@ant-design/icons';
import { jobsApi, annotationsApi, exportApi } from '../services/api';

const { Search } = Input;

function getStateTag(state: string) {
  switch (state) {
    case 'completed':
      return <Tag icon={<CheckCircleOutlined />} color="success">Completed</Tag>;
    case 'in_progress':
      return <Tag icon={<PlayCircleOutlined />} color="processing">In Progress</Tag>;
    default:
      return <Tag icon={<ClockCircleOutlined />} color="default">New</Tag>;
  }
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

type ExportFormat = 'yolo' | 'coco' | 'custom' | 'annotated_image' | 'json';

export function ExportDashboard() {
  const [searchText, setSearchText] = useState('');
  const [filterState, setFilterState] = useState('all');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('yolo');
  const [exportingJobId, setExportingJobId] = useState<string | null>(null);
  const [jobs, setJobs] = useState<any[]>([]);

  useEffect(() => {
    jobsApi.list(searchText).then(setJobs).catch(() => {});
  }, [searchText]);

  const filteredJobs = jobs.filter((job) => {
    return filterState === 'all' || job.state === filterState;
  });

  const handleExport = useCallback(async (job: any) => {
    const jobId = job.job_id;
    setExportingJobId(jobId);
    try {
      if (exportFormat === 'annotated_image') {
        const blob = await annotationsApi.renderImage(jobId, 0, '');
        downloadBlob(blob, `job_${jobId}_annotated.png`);
        message.success('Downloaded annotated image');
      } else if (exportFormat === 'json') {
        const data = await annotationsApi.export(jobId);
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        downloadBlob(blob, `job_${jobId}_annotations.json`);
        message.success('Exported annotations as JSON');
      } else {
        const blob = await exportApi.downloadZip(jobId, exportFormat as 'yolo' | 'coco' | 'custom');
        downloadBlob(blob, `export_${jobId}_${exportFormat}.zip`);
        message.success(`Exported as ${exportFormat.toUpperCase()} ZIP`);
      }
    } catch {
      message.error('Export failed');
    } finally {
      setExportingJobId(null);
    }
  }, [exportFormat]);

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="mb-2" style={{ fontSize: '28px', fontWeight: 600 }}>
          Export Annotations
        </h1>
        <p style={{ color: '#8c8c8c', fontSize: '14px' }}>
          Download annotations in multiple formats: YOLO, COCO, Custom JSON, or rendered images.
        </p>
      </div>

      <div className="mb-6 flex items-center justify-between flex-wrap gap-3">
        <Space size="middle">
          <Search
            placeholder="Search jobs..."
            prefix={<SearchOutlined />}
            style={{ width: 300 }}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
          <Select
            style={{ width: 150 }}
            value={filterState}
            onChange={setFilterState}
            options={[
              { value: 'all', label: 'All States' },
              { value: 'completed', label: 'Completed' },
              { value: 'in_progress', label: 'In Progress' },
              { value: 'new', label: 'New' },
            ]}
          />
        </Space>
        <Radio.Group
          value={exportFormat}
          onChange={(e) => setExportFormat(e.target.value)}
          optionType="button"
          buttonStyle="solid"
        >
          <Radio.Button value="yolo">
            <FileZipOutlined className="mr-1" /> YOLO
          </Radio.Button>
          <Radio.Button value="coco">
            <FileTextOutlined className="mr-1" /> COCO
          </Radio.Button>
          <Radio.Button value="custom">
            <FileTextOutlined className="mr-1" /> Custom
          </Radio.Button>
          <Radio.Button value="annotated_image">
            <FileImageOutlined className="mr-1" /> Image
          </Radio.Button>
          <Radio.Button value="json">
            <FileTextOutlined className="mr-1" /> JSON
          </Radio.Button>
        </Radio.Group>
      </div>

      {(exportFormat === 'yolo' || exportFormat === 'coco' || exportFormat === 'custom') && (
        <div
          className="mb-4 px-4 py-3 rounded-lg"
          style={{ background: '#e6f4ff', border: '1px solid #91caff', fontSize: '13px', color: '#0958d9' }}
        >
          <FileZipOutlined className="mr-2" />
          {exportFormat === 'yolo' && 'YOLO export: ZIP with annotated patches in images/ + labels/*.txt'}
          {exportFormat === 'coco' && 'COCO export: ZIP with annotated patches in images/ + coco.json'}
          {exportFormat === 'custom' && 'Custom export: ZIP with annotated patches in images/ + labels/*.json'}
        </div>
      )}

      <div className="space-y-3">
        {filteredJobs.map((job) => (
          <Card
            key={job.job_id}
            style={{ borderRadius: '8px' }}
            styles={{ body: { padding: '16px 24px' } }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-6 flex-1">
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    background: job.state === 'completed' ? '#f6ffed'
                      : job.state === 'in_progress' ? '#e6f4ff' : '#fafafa',
                    border: `1px solid ${
                      job.state === 'completed' ? '#b7eb8f'
                      : job.state === 'in_progress' ? '#91caff' : '#d9d9d9'
                    }`,
                  }}
                >
                  {exportFormat === 'annotated_image' ? (
                    <FileImageOutlined style={{ fontSize: 18, color: '#1677ff' }} />
                  ) : (
                    <FileZipOutlined style={{ fontSize: 18, color: '#1677ff' }} />
                  )}
                </div>

                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-1">
                    <span style={{ fontWeight: 600, fontSize: '15px' }}>
                      Job #{job.job_id?.slice(-6)}
                    </span>
                    <span style={{ fontSize: '14px', color: '#595959' }}>
                      {job.project_name} / {job.task_name}
                    </span>
                    {getStateTag(job.state)}
                    <Tag color="blue">{job.stage}</Tag>
                  </div>
                  <div style={{ fontSize: '13px', color: '#8c8c8c' }}>
                    Frames: {job.start_frame}-{job.stop_frame} &middot;
                    Assignee: {job.assignee || 'Unassigned'}
                  </div>
                </div>
              </div>

              <Button
                type="primary"
                icon={exportingJobId === job.job_id ? <LoadingOutlined /> : <DownloadOutlined />}
                loading={exportingJobId === job.job_id}
                onClick={() => handleExport(job)}
              >
                Export {exportFormat.toUpperCase()}
              </Button>
            </div>
          </Card>
        ))}

        {filteredJobs.length === 0 && (
          <div className="text-center py-16" style={{ color: '#8c8c8c' }}>
            <ExportOutlined style={{ fontSize: 48, marginBottom: 12, display: 'block' }} />
            <p style={{ fontSize: 16 }}>No jobs found</p>
            <p style={{ fontSize: 13 }}>Create and annotate jobs to export them</p>
          </div>
        )}
      </div>
    </div>
  );
}
