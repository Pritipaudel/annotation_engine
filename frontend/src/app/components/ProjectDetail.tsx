import { useState, useEffect } from 'react';
import { Button, Tabs, Tag, Space, Card, Modal, Input, Upload, Select, Popover, message, Divider } from 'antd';
import type { UploadFile } from 'antd';
import { ArrowLeftOutlined, EditOutlined, PlusOutlined, InboxOutlined, DeleteOutlined, RobotOutlined } from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router';
import { projectsApi, tasksApi, jobsApi, modelsApi, authApi, type MLModelSummary } from '../services/api';

const { TabPane } = Tabs;
const { Dragger } = Upload;
const { TextArea } = Input;

interface Attribute {
  id: string;
  name: string;
  type: 'select' | 'radio' | 'checkbox' | 'number' | 'text';
  values?: string[];
  defaultValue?: string;
}

interface Label {
  id: string;
  name: string;
  color: string;
  parentName?: string;
  type: 'any' | 'rectangle' | 'polygon' | 'polyline' | 'points' | 'ellipse' | 'cuboid' | 'skeleton' | 'tag' | 'mask';
  attributes: Attribute[];
}

const PRESET_COLORS = [
  '#f44336', '#e91e63', '#9c27b0', '#673ab7', '#3f51b5', 
  '#2196f3', '#03a9f4', '#00bcd4', '#009688', '#4caf50',
  '#8bc34a', '#cddc39', '#ffeb3b', '#ffc107', '#ff9800',
  '#ff5722', '#795548', '#9e9e9e', '#607d8b', '#1890ff'
];

export function ProjectDetail() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [taskName, setTaskName] = useState('');
  const [taskSubset, setTaskSubset] = useState('Train');
  const [taskAssignee, setTaskAssignee] = useState<string | undefined>(undefined);
  const [taskAnnotationType, setTaskAnnotationType] = useState('detection');
  const [taskCreateLabels, setTaskCreateLabels] = useState<Label[]>([]);
  const [modelModalOpen, setModelModalOpen] = useState(false);
  const [activeModels, setActiveModels] = useState<MLModelSummary[]>([]);
  const [selectedModelId, setSelectedModelId] = useState('');
  const [assignUserOptions, setAssignUserOptions] = useState<{ value: string; label: string }[]>([]);
  const [draftLblName, setDraftLblName] = useState('');
  const [draftLblParent, setDraftLblParent] = useState<string | undefined>(undefined);
  const [draftLblColor, setDraftLblColor] = useState('#1890ff');
  const [draftLblType, setDraftLblType] = useState<Label['type']>('any');
  const [project, setProject] = useState<any>(null);
  const [tasks, setTasks] = useState<any[]>([]);
  const [labels, setLabels] = useState<Label[]>([]);
  const [currentLabel, setCurrentLabel] = useState<Partial<Label>>({
    name: '',
    color: '#1890ff',
    type: 'any',
    attributes: []
  });
  const [isAttributeModalVisible, setIsAttributeModalVisible] = useState(false);
  const [currentAttribute, setCurrentAttribute] = useState<Partial<Attribute>>({
    name: '',
    type: 'select',
    values: []
  });
  const [attributeValue, setAttributeValue] = useState('');

  useEffect(() => {
    if (!id) return;
    projectsApi.get(id).then((p: any) => {
      setProject(p);
      if (p.labels?.length) {
        setLabels(p.labels.map((l: any, idx: number) => ({
          id: l.id || String(idx),
          name: l.name,
          color: l.color || '#1890ff',
          parentName: l.parent_name || '',
          type: l.label_type || 'any',
          attributes: (l.attributes || []).map((a: any, ai: number) => ({
            id: a.id || String(ai),
            name: a.name,
            type: a.input_type || 'select',
            values: a.values || [],
          })),
        })));
      }
    }).catch(() => {});
    tasksApi.listForProject(id).then(setTasks).catch(() => {});
  }, [id]);

  const handleSaveLabels = async () => {
    if (!id) return;
    try {
      await projectsApi.update(id, {
        name: project?.name || 'Project',
        labels: labels.map((l) => ({
          name: l.name,
          parent_name: l.parentName || '',
          label_type: l.type,
          color: l.color,
          attributes: l.attributes.map((a) => ({
            name: a.name,
            input_type: a.type,
            values: a.values || [],
          })),
        })),
      });
      message.success('Labels saved');
    } catch {
      message.error('Failed to save labels');
    }
  };

  useEffect(() => {
    authApi.listUsersForAssign().then((users) => {
      setAssignUserOptions(
        users.map((u) => ({ value: u.username, label: `${u.username} (${u.email})` })),
      );
    }).catch(() => {});
  }, []);

  const [taskImageFileList, setTaskImageFileList] = useState<UploadFile[]>([]);

  const openCreateTaskModal = () => {
    setTaskCreateLabels(
      labels.map((l) => ({
        ...l,
        id: l.id || String(Math.random()),
        parentName: l.parentName || '',
      })),
    );
    setSelectedModelId('');
    setTaskAssignee(undefined);
    setTaskName('');
    setTaskSubset('Train');
    setTaskImageFileList([]);
    setIsModalVisible(true);
    modelsApi.listActive().then(setActiveModels).catch(() => {});
  };

  const handleCreateTask = async () => {
    if (!id || !taskName.trim()) return;
    try {
      const created = await tasksApi.create(id, {
        name: taskName.trim(),
        subset: taskSubset,
        annotation_type: taskAnnotationType,
        assignee: taskAssignee || '',
        default_ml_model_id: selectedModelId || '',
        labels: taskCreateLabels.map((l) => ({
          name: l.name,
          parent_name: l.parentName || '',
          label_type: l.type,
          color: l.color,
          attributes: l.attributes.map((a) => ({
            name: a.name,
            input_type: a.type,
            values: a.values || [],
          })),
        })),
      });
      const taskId = created.task_id as string;
      const files: File[] = [];
      for (const f of taskImageFileList) {
        const o = f.originFileObj;
        if (o instanceof File) files.push(o);
      }
      if (files.length > 0) {
        await tasksApi.uploadImages(taskId, files);
      }
      // Job is automatically created by the backend
      message.success(
        files.length
          ? `Task created with ${files.length} image(s) and an auto-created job`
          : 'Task and job created successfully',
      );
      setIsModalVisible(false);
      setTaskName('');
      setSelectedModelId('');
      setTaskImageFileList([]);
      tasksApi.listForProject(id).then(setTasks).catch(() => {});
    } catch {
      message.error('Failed to create task');
    }
  };

  const addDraftTaskLabel = () => {
    if (!draftLblName.trim()) return;
    const newLabel: Label = {
      id: Date.now().toString(),
      name: draftLblName.trim(),
      color: draftLblColor,
      type: draftLblType,
      parentName: draftLblParent || '',
      attributes: [],
    };
    setTaskCreateLabels((prev) => [...prev, newLabel]);
    setDraftLblName('');
    setDraftLblParent(undefined);
  };

  const removeTaskCreateLabel = (lid: string) => {
    setTaskCreateLabels((prev) => prev.filter((l) => l.id !== lid));
  };

  const taskImageUploadProps = {
    name: 'file',
    multiple: true,
    fileList: taskImageFileList,
    beforeUpload: () => false,
    onChange: ({ fileList }: { fileList: UploadFile[] }) => setTaskImageFileList(fileList),
  };

  const handleAddLabel = () => {
    const newLabel: Label = {
      id: (labels.length + 1).toString(),
      name: currentLabel.name || 'New Label',
      color: currentLabel.color || '#1890ff',
      type: currentLabel.type || 'any',
      attributes: currentLabel.attributes || []
    };
    setLabels([...labels, newLabel]);
    setCurrentLabel({
      name: '',
      color: '#1890ff',
      type: 'any',
      attributes: []
    });
  };

  const handleAddAttribute = () => {
    const newAttribute: Attribute = {
      id: (currentLabel.attributes?.length || 0).toString(),
      name: currentAttribute.name || 'New Attribute',
      type: currentAttribute.type || 'select',
      values: currentAttribute.values || []
    };
    setCurrentLabel({
      ...currentLabel,
      attributes: [...(currentLabel.attributes || []), newAttribute]
    });
    setCurrentAttribute({
      name: '',
      type: 'select',
      values: []
    });
    setIsAttributeModalVisible(false);
  };

  const handleDeleteLabel = (labelId: string) => {
    setLabels(labels.filter(label => label.id !== labelId));
  };

  const handleDeleteAttribute = (attributeId: string) => {
    setCurrentLabel({
      ...currentLabel,
      attributes: currentLabel.attributes?.filter(attr => attr.id !== attributeId) || []
    });
  };

  const handleAddAttributeValue = () => {
    if (attributeValue.trim()) {
      setCurrentAttribute({
        ...currentAttribute,
        values: [...(currentAttribute.values || []), attributeValue.trim()]
      });
      setAttributeValue('');
    }
  };

  const handleRemoveAttributeValue = (value: string) => {
    setCurrentAttribute({
      ...currentAttribute,
      values: currentAttribute.values?.filter(v => v !== value) || []
    });
  };

  const handleSaveAttribute = () => {
    if (currentAttribute.name && currentAttribute.name.trim()) {
      const newAttribute: Attribute = {
        id: Date.now().toString(),
        name: currentAttribute.name,
        type: currentAttribute.type || 'select',
        values: currentAttribute.values || [],
        defaultValue: currentAttribute.defaultValue
      };
      setCurrentLabel({
        ...currentLabel,
        attributes: [...(currentLabel.attributes || []), newAttribute]
      });
      setCurrentAttribute({
        name: '',
        type: 'select',
        values: []
      });
      setAttributeValue('');
      setIsAttributeModalVisible(false);
    }
  };

  const handleRemoveCurrentAttribute = (attrId: string) => {
    setCurrentLabel({
      ...currentLabel,
      attributes: currentLabel.attributes?.filter(attr => attr.id !== attrId) || []
    });
  };

  const ColorPicker = () => (
    <div className="p-2" style={{ width: '240px' }}>
      <div className="grid grid-cols-5 gap-2">
        {PRESET_COLORS.map((color) => (
          <div
            key={color}
            className="w-8 h-8 rounded cursor-pointer border-2 hover:scale-110 transition-transform"
            style={{ 
              backgroundColor: color,
              borderColor: currentLabel.color === color ? '#000' : '#d9d9d9'
            }}
            onClick={() => setCurrentLabel({ ...currentLabel, color })}
          />
        ))}
      </div>
    </div>
  );

  const constructorContent = (
    <div className="space-y-4 p-4">
      {/* Label Input Area */}
      <div className="flex items-center gap-3">
        <Input
          placeholder="Label name"
          value={currentLabel.name}
          onChange={(e) => setCurrentLabel({ ...currentLabel, name: e.target.value })}
          style={{ width: '200px' }}
          onPressEnter={handleAddLabel}
        />
        <Select
          value={currentLabel.type}
          onChange={(value) => setCurrentLabel({ ...currentLabel, type: value })}
          style={{ width: '120px' }}
          options={[
            { value: 'any', label: 'Any' },
            { value: 'rectangle', label: 'Rectangle' },
            { value: 'polygon', label: 'Polygon' },
            { value: 'polyline', label: 'Polyline' },
            { value: 'points', label: 'Points' },
            { value: 'ellipse', label: 'Ellipse' },
            { value: 'cuboid', label: 'Cuboid' },
            { value: 'skeleton', label: 'Skeleton' },
            { value: 'tag', label: 'Tag' },
            { value: 'mask', label: 'Mask' },
          ]}
        />
        <Popover content={<ColorPicker />} trigger="click" placement="bottom">
          <Button 
            icon={<EditOutlined />}
            style={{ 
              width: '40px', 
              height: '40px',
              padding: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative'
            }}
          >
            <div 
              className="absolute w-5 h-5 rounded-full"
              style={{ 
                backgroundColor: currentLabel.color,
                border: '2px solid white',
                boxShadow: '0 0 0 1px #d9d9d9'
              }}
            />
          </Button>
        </Popover>
        <Button 
          icon={<PlusOutlined />}
          onClick={() => setIsAttributeModalVisible(true)}
        >
          Add an attribute
        </Button>
      </div>

      {/* Current Label Attributes */}
      {currentLabel.attributes && currentLabel.attributes.length > 0 && (
        <div className="ml-4 space-y-2">
          <div className="text-gray-600" style={{ fontSize: '13px' }}>Attributes:</div>
          {currentLabel.attributes.map((attr) => (
            <div key={attr.id} className="flex items-center gap-2">
              <Tag color="blue" closable onClose={() => handleRemoveCurrentAttribute(attr.id)}>
                {attr.name} ({attr.type})
                {attr.values && attr.values.length > 0 && `: ${attr.values.join(', ')}`}
              </Tag>
            </div>
          ))}
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex gap-2">
        <Button 
          type="primary" 
          onClick={handleAddLabel}
          disabled={!currentLabel.name || !currentLabel.name.trim()}
        >
          Continue
        </Button>
        <Button 
          danger
          onClick={() => setCurrentLabel({
            name: '',
            color: '#1890ff',
            type: 'any',
            attributes: []
          })}
        >
          Cancel
        </Button>
      </div>

      {/* Labels List */}
      {labels.length > 0 && (
        <div className="mt-6 pt-6 border-t" style={{ borderColor: '#d9d9d9' }}>
          <h3 className="mb-3 font-medium">Added Labels:</h3>
          <div className="space-y-3">
            {labels.map((label) => (
              <div 
                key={label.id}
                className="p-3 border rounded-lg"
                style={{ borderColor: '#d9d9d9', borderRadius: '6px' }}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <div 
                      className="w-4 h-4 rounded"
                      style={{ backgroundColor: label.color }}
                    />
                    <span className="font-medium">{label.name}</span>
                    <Tag>{label.type}</Tag>
                  </div>
                  <Button
                    type="text"
                    danger
                    size="small"
                    icon={<DeleteOutlined />}
                    onClick={() => handleDeleteLabel(label.id)}
                  />
                </div>
                {label.attributes.length > 0 && (
                  <div className="ml-6 space-y-1">
                    {label.attributes.map((attr) => (
                      <div key={attr.id} className="text-gray-600" style={{ fontSize: '13px' }}>
                        • {attr.name} ({attr.type})
                        {attr.values && attr.values.length > 0 && `: ${attr.values.join(', ')}`}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="p-8">
      <div className="mb-6">
        <Button
          type="text"
          icon={<ArrowLeftOutlined />}
          onClick={() => navigate('/dashboard')}
          className="mb-4"
        >
          Back to projects
        </Button>
        <div className="flex items-center gap-3">
          <h1 style={{ fontSize: '32px', fontWeight: 600, margin: 0 }}>{project?.name || 'Project'}</h1>
          <EditOutlined style={{ fontSize: '20px', color: '#8c8c8c', cursor: 'pointer' }} />
        </div>
      </div>

      <Card className="mb-6" style={{ borderRadius: '8px' }}>
        <h2 className="mb-4" style={{ fontSize: '18px', fontWeight: 600 }}>Labels</h2>
        <Tabs defaultActiveKey="constructor">
          <TabPane tab="Constructor" key="constructor">
            {constructorContent}
          </TabPane>
          <TabPane tab="Raw" key="raw">
            <Input.TextArea
              rows={4}
              placeholder='[{"name": "b1", "color": "#ff4d4f"}]'
              defaultValue={JSON.stringify(labels, null, 2)}
            />
          </TabPane>
        </Tabs>
      </Card>

      <Card style={{ borderRadius: '8px' }}>
        <div className="flex items-center justify-between mb-4">
          <h2 style={{ fontSize: '18px', fontWeight: 600, margin: 0 }}>Tasks</h2>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreateTaskModal}>
            Create Task
          </Button>
        </div>

        <div className="space-y-4">
          {tasks.map((task) => (
            <div
              key={task.task_id}
              className="flex items-center gap-4 p-4 border border-gray-200 rounded-lg hover:bg-gray-50"
              style={{ borderColor: '#d9d9d9', borderRadius: '8px' }}
            >
              <div
                className="w-32 h-20 flex-shrink-0 rounded flex items-center justify-center"
                style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', borderRadius: 6 }}
              >
                <span style={{ fontSize: 20, fontWeight: 700, color: '#fff' }}>
                  {task.name?.charAt(0)?.toUpperCase() || 'T'}
                </span>
              </div>
              <div className="flex-1">
                <h3 className="font-medium mb-1" style={{ fontSize: '16px' }}>{task.name}</h3>
                <Tag color={task.annotation_type === 'segmentation' ? 'purple' : task.annotation_type === 'classification' ? 'green' : 'blue'}>
                  {task.annotation_type || 'detection'}
                </Tag>
                <div className="text-gray-500 mt-1" style={{ fontSize: '13px' }}>
                  {task.job_count ?? 0} jobs &middot; Subset: {task.subset || 'Train'}
                  {task.assignee ? ` · Assigned: ${task.assignee}` : ''}
                </div>
              </div>
              <Button
                type="primary"
                onClick={() => navigate(`/dashboard/tasks/${task.task_id}`)}
              >
                Open
              </Button>
            </div>
          ))}
          {tasks.length === 0 && (
            <div className="text-center py-8" style={{ color: '#8c8c8c' }}>
              <p>No tasks yet. Create one to get started.</p>
            </div>
          )}
        </div>
      </Card>

      <Modal
        title="Create a new task"
        open={isModalVisible}
        onCancel={() => setIsModalVisible(false)}
        footer={[
          <Button key="cancel" onClick={() => setIsModalVisible(false)}>
            Cancel
          </Button>,
          <Button key="submit" type="primary" onClick={handleCreateTask}>
            Create
          </Button>,
        ]}
        width={720}
      >
        <div className="space-y-4">
          <div>
            <label className="block mb-2 font-medium">Name</label>
            <Input
              placeholder="Task name"
              value={taskName}
              onChange={(e) => setTaskName(e.target.value)}
            />
          </div>
          <div>
            <label className="block mb-2 font-medium">Project</label>
            <Input value={project?.name || 'Project'} disabled />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block mb-2 font-medium">Subset</label>
              <Select
                value={taskSubset}
                onChange={setTaskSubset}
                style={{ width: '100%' }}
                options={[
                  { value: 'Train', label: 'Train' },
                  { value: 'Validation', label: 'Validation' },
                  { value: 'Test', label: 'Test' },
                ]}
              />
            </div>
            <div>
              <label className="block mb-2 font-medium">Assigned to</label>
              <Select
                showSearch
                allowClear
                placeholder="Select a user"
                style={{ width: '100%' }}
                optionFilterProp="label"
                value={taskAssignee}
                options={assignUserOptions}
                onChange={setTaskAssignee}
              />
            </div>
          </div>

          <div>
            <label className="block mb-2 font-medium">Model (optional)</label>
            <Space wrap>
              <Button icon={<RobotOutlined />} onClick={() => setModelModalOpen(true)}>
                {selectedModelId
                  ? activeModels.find((m) => m.model_id === selectedModelId)?.name || 'Change model'
                  : 'Select model'}
              </Button>
              {selectedModelId && (
                <Button type="link" danger onClick={() => setSelectedModelId('')}>
                  Clear
                </Button>
              )}
            </Space>
            <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 4 }}>
              You can skip this and continue without a default model.
            </div>
          </div>

          <Divider plain titlePlacement="start">
            Labels &amp; sub-labels
          </Divider>
          <div className="border rounded-lg p-3" style={{ borderColor: '#d9d9d9' }}>
            <div className="flex flex-wrap gap-2 mb-3">
              <Input
                placeholder="Label name"
                value={draftLblName}
                onChange={(e) => setDraftLblName(e.target.value)}
                style={{ width: 160 }}
              />
              <Select
                placeholder="Parent (sub-label)"
                allowClear
                style={{ width: 160 }}
                value={draftLblParent}
                options={taskCreateLabels.map((l) => ({ value: l.name, label: l.name }))}
                onChange={setDraftLblParent}
              />
              <Select
                value={draftLblType}
                onChange={(v) => setDraftLblType(v)}
                style={{ width: 130 }}
                options={[
                  { value: 'any', label: 'Any' },
                  { value: 'rectangle', label: 'Rectangle' },
                  { value: 'polygon', label: 'Polygon' },
                  { value: 'tag', label: 'Tag' },
                ]}
              />
              <Popover
                content={
                  <div className="grid grid-cols-5 gap-1 p-1" style={{ width: 200 }}>
                    {PRESET_COLORS.map((c) => (
                      <button
                        type="button"
                        key={c}
                        className="w-7 h-7 rounded border"
                        style={{ background: c, borderColor: draftLblColor === c ? '#000' : '#ddd' }}
                        onClick={() => setDraftLblColor(c)}
                      />
                    ))}
                  </div>
                }
                trigger="click"
              >
                <Button style={{ background: draftLblColor, color: '#fff', border: 'none' }}>Color</Button>
              </Popover>
              <Button type="primary" onClick={addDraftTaskLabel}>
                Add label
              </Button>
            </div>
            <Space wrap>
              {taskCreateLabels.map((label) => (
                <Tag
                  key={label.id}
                  color={label.color}
                  closable
                  onClose={() => removeTaskCreateLabel(label.id)}
                >
                  {label.parentName ? `${label.parentName} › ${label.name}` : label.name}
                </Tag>
              ))}
            </Space>
            {taskCreateLabels.length === 0 && (
              <span style={{ fontSize: 13, color: '#8c8c8c' }}>
                No task-specific labels — project labels will be used in the workbench.
              </span>
            )}
          </div>

          <div>
            <label className="block mb-2 font-medium">Select files</label>
            <Dragger {...taskImageUploadProps} style={{ borderRadius: '8px' }}>
              <p className="ant-upload-drag-icon">
                <InboxOutlined style={{ fontSize: '48px', color: '#1890ff' }} />
              </p>
              <p className="ant-upload-text">Click or drag images — they attach to this task</p>
              <p className="ant-upload-hint">
                Multiple files become frames 0…N−1; a job covering all frames is created automatically.
              </p>
            </Dragger>
          </div>
        </div>
      </Modal>

      <Modal
        title="Select default model"
        open={modelModalOpen}
        onCancel={() => setModelModalOpen(false)}
        footer={[
          <Button key="skip" onClick={() => { setSelectedModelId(''); setModelModalOpen(false); }}>
            Continue without model
          </Button>,
          <Button
            key="ok"
            type="primary"
            disabled={!selectedModelId}
            onClick={() => setModelModalOpen(false)}
          >
            Use selected model
          </Button>,
        ]}
      >
        <p style={{ marginBottom: 12, color: '#595959' }}>
          Pick an active model for this task, or continue without one.
        </p>
        <Select
          placeholder="Choose a model..."
          style={{ width: '100%' }}
          value={selectedModelId || undefined}
          onChange={setSelectedModelId}
          options={activeModels.map((m) => ({
            value: m.model_id,
            label: `${m.name} (${m.model_type})`,
          }))}
        />
      </Modal>

      <Modal
        title="Add Attribute"
        open={isAttributeModalVisible}
        onCancel={() => setIsAttributeModalVisible(false)}
        footer={[
          <Button key="cancel" onClick={() => setIsAttributeModalVisible(false)}>
            Cancel
          </Button>,
          <Button key="submit" type="primary" onClick={handleSaveAttribute}>
            Save
          </Button>,
        ]}
        width={400}
      >
        <div className="space-y-4">
          <div>
            <label className="block mb-2 font-medium">Name</label>
            <Input
              placeholder="Attribute name"
              value={currentAttribute.name}
              onChange={(e) => setCurrentAttribute({ ...currentAttribute, name: e.target.value })}
            />
          </div>
          <div>
            <label className="block mb-2 font-medium">Type</label>
            <Select
              value={currentAttribute.type}
              onChange={(value) => setCurrentAttribute({ ...currentAttribute, type: value })}
              style={{ width: '100%' }}
              options={[
                { value: 'select', label: 'Select' },
                { value: 'radio', label: 'Radio' },
                { value: 'checkbox', label: 'Checkbox' },
                { value: 'number', label: 'Number' },
                { value: 'text', label: 'Text' },
              ]}
            />
          </div>
          {currentAttribute.type === 'select' && (
            <div>
              <label className="block mb-2 font-medium">Values</label>
              <div className="flex items-center gap-2">
                <Input
                  placeholder="Add value"
                  value={attributeValue}
                  onChange={(e) => setAttributeValue(e.target.value)}
                />
                <Button type="primary" onClick={handleAddAttributeValue}>
                  Add
                </Button>
              </div>
              {currentAttribute.values && currentAttribute.values.length > 0 && (
                <div className="mt-2">
                  <Space wrap>
                    {currentAttribute.values.map((value) => (
                      <Tag key={value} closable onClose={() => handleRemoveAttributeValue(value)}>
                        {value}
                      </Tag>
                    ))}
                  </Space>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}