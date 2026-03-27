import { useState, useEffect } from 'react';
import { Card, Input, Button, Select, Space, Tag, Dropdown, Modal, Form, message } from 'antd';
import { PlusOutlined, MoreOutlined, SearchOutlined, RobotOutlined } from '@ant-design/icons';
import { modelsApi } from '../services/api';

const { Search } = Input;

const MODEL_TYPE_LABELS: Record<string, string> = {
  detection: 'Object Detection',
  classification: 'Classification',
  segmentation: 'Segmentation',
  instance: 'Instance Segmentation',
  keypoint: 'Keypoint Detection',
};

function formatDate(value: string | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString();
}

function getStatusColor(status: string) {
  switch (status) {
    case 'active': return 'success';
    case 'training': return 'processing';
    default: return 'default';
  }
}

export function ModelsDashboard() {
  const [searchText, setSearchText] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [form] = Form.useForm();
  const [models, setModels] = useState<any[]>([]);

  const fetchModels = () => {
    modelsApi
      .list({ search: searchText || undefined, type: typeFilter || undefined })
      .then(setModels)
      .catch(() => {});
  };

  useEffect(() => { fetchModels(); }, [searchText, typeFilter]);

  const handleUploadModel = () => {
    form.validateFields().then(async (values) => {
      try {
        await modelsApi.create({
          name: values.name,
          model_type: values.model_type,
          framework: values.framework,
          description: values.description || '',
          labels: values.labels
            ? values.labels.split(',').map((s: string) => s.trim()).filter(Boolean)
            : [],
        });
        message.success('Model created');
        setIsModalVisible(false);
        form.resetFields();
        fetchModels();
      } catch {
        message.error('Failed to create model');
      }
    });
  };

  const menuItems = [
    { key: '1', label: 'Edit' },
    { key: '2', label: 'Deploy' },
    { key: '3', label: 'Delete' },
  ];

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="mb-6" style={{ fontSize: '28px', fontWeight: 600 }}>Models</h1>
        <Space className="mb-6" size="middle" style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space size="middle">
            <Search
              placeholder="Search models"
              prefix={<SearchOutlined />}
              style={{ width: 300 }}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            <Select
              placeholder="Filter by type"
              style={{ width: 180 }}
              value={typeFilter || 'all'}
              onChange={(v) => setTypeFilter(v === 'all' ? '' : v)}
              options={[
                { value: 'all', label: 'All Types' },
                { value: 'detection', label: 'Object Detection' },
                { value: 'classification', label: 'Classification' },
                { value: 'segmentation', label: 'Segmentation' },
              ]}
            />
          </Space>
          <Button type="primary" icon={<PlusOutlined />} size="large" onClick={() => setIsModalVisible(true)}>
            Upload Model
          </Button>
        </Space>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {models.map((model) => (
          <Card
            key={model.model_id}
            hoverable
            style={{ borderRadius: '8px', border: '1px solid #d9d9d9' }}
            styles={{ body: { padding: 0 } }}
          >
            <div
              className="h-40 overflow-hidden flex items-center justify-center"
              style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}
            >
              <RobotOutlined style={{ fontSize: '64px', color: 'white', opacity: 0.9 }} />
            </div>
            <div className="p-4">
              <div className="flex items-start justify-between mb-2">
                <h3 className="font-medium" style={{ fontSize: '16px' }}>{model.name}</h3>
                <Dropdown menu={{ items: menuItems }} trigger={['click']}>
                  <Button type="text" icon={<MoreOutlined />} size="small" onClick={(e) => e.stopPropagation()} />
                </Dropdown>
              </div>
              <div className="space-y-1 mb-3">
                <div className="flex items-center justify-between text-gray-600" style={{ fontSize: '13px' }}>
                  <span>Type:</span>
                  <span className="font-medium text-gray-800">
                    {MODEL_TYPE_LABELS[model.model_type] || model.model_type}
                  </span>
                </div>
                <div className="flex items-center justify-between text-gray-600" style={{ fontSize: '13px' }}>
                  <span>Framework:</span>
                  <Tag color="blue" style={{ margin: 0 }}>{model.framework}</Tag>
                </div>
                {model.accuracy && (
                  <div className="flex items-center justify-between text-gray-600" style={{ fontSize: '13px' }}>
                    <span>Accuracy:</span>
                    <span className="font-medium text-green-600">{model.accuracy}</span>
                  </div>
                )}
                <div className="flex items-center justify-between text-gray-600" style={{ fontSize: '13px' }}>
                  <span>Status:</span>
                  <Tag color={getStatusColor(model.status)} style={{ margin: 0, textTransform: 'capitalize' }}>
                    {model.status}
                  </Tag>
                </div>
              </div>
              <div className="text-gray-500" style={{ fontSize: '13px', borderTop: '1px solid #f0f0f0', paddingTop: '8px' }}>
                <div>Updated {formatDate(model.updated_at)}</div>
              </div>
            </div>
          </Card>
        ))}

        {models.length === 0 && (
          <div className="col-span-full text-center py-16" style={{ color: '#8c8c8c' }}>
            <p>No models found</p>
          </div>
        )}
      </div>

      <Modal
        title="Upload Model"
        open={isModalVisible}
        onCancel={() => { setIsModalVisible(false); form.resetFields(); }}
        footer={[
          <Button key="cancel" onClick={() => { setIsModalVisible(false); form.resetFields(); }}>Cancel</Button>,
          <Button key="submit" type="primary" onClick={handleUploadModel}>Create</Button>,
        ]}
        width={600}
      >
        <Form form={form} layout="vertical">
          <Form.Item label="Model Name" name="name" rules={[{ required: true, message: 'Required' }]}>
            <Input placeholder="e.g., YOLOv8-Detection" />
          </Form.Item>
          <Form.Item label="Model Type" name="model_type" rules={[{ required: true, message: 'Required' }]}>
            <Select
              placeholder="Select model type"
              options={[
                { value: 'detection', label: 'Object Detection' },
                { value: 'classification', label: 'Classification' },
                { value: 'segmentation', label: 'Segmentation' },
                { value: 'instance', label: 'Instance Segmentation' },
                { value: 'keypoint', label: 'Keypoint Detection' },
              ]}
            />
          </Form.Item>
          <Form.Item label="Framework" name="framework" rules={[{ required: true, message: 'Required' }]}>
            <Select
              placeholder="Select framework"
              options={[
                { value: 'pytorch', label: 'PyTorch' },
                { value: 'tensorflow', label: 'TensorFlow' },
                { value: 'onnx', label: 'ONNX' },
                { value: 'keras', label: 'Keras' },
              ]}
            />
          </Form.Item>
          <Form.Item label="Labels (comma-separated)" name="labels">
            <Input placeholder="e.g., person, car, dog" />
          </Form.Item>
          <Form.Item label="Description" name="description">
            <Input.TextArea rows={3} placeholder="Optional description" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
