import { useState } from 'react';
import { Form, Input, Button, Tabs, Card, Select, Modal, Popover, Tag, message } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router';
import { projectsApi } from '../services/api';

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
  type: 'any' | 'rectangle' | 'polygon' | 'polyline' | 'points' | 'ellipse' | 'cuboid' | 'skeleton' | 'tag' | 'mask';
  attributes: Attribute[];
}

const PRESET_COLORS = [
  '#f44336', '#e91e63', '#9c27b0', '#673ab7', '#3f51b5', 
  '#2196f3', '#03a9f4', '#00bcd4', '#009688', '#4caf50',
  '#8bc34a', '#cddc39', '#ffeb3b', '#ffc107', '#ff9800',
  '#ff5722', '#795548', '#9e9e9e', '#607d8b', '#1890ff'
];

export function CreateProject() {
  const navigate = useNavigate();
  const [form] = Form.useForm();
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

  const buildApiLabels = () =>
    labels.map((l) => ({
      name: l.name,
      label_type: l.type,
      color: l.color,
      attributes: l.attributes.map((a) => ({
        name: a.name,
        input_type: a.type,
        values: a.values || [],
      })),
    }));

  const handleSubmitAndOpen = () => {
    form.validateFields().then(async (values) => {
      try {
        const project = await projectsApi.create(values.name, buildApiLabels());
        message.success('Project created');
        navigate(`/dashboard/projects/${project.project_id}`);
      } catch {
        message.error('Failed to create project');
      }
    });
  };

  const handleSubmitAndContinue = () => {
    form.validateFields().then(async (values) => {
      try {
        await projectsApi.create(values.name, buildApiLabels());
        message.success('Project created');
        form.resetFields();
        setLabels([]);
      } catch {
        message.error('Failed to create project');
      }
    });
  };

  const handleAddLabel = () => {
    if (currentLabel.name && currentLabel.name.trim()) {
      const newLabel: Label = {
        id: Date.now().toString(),
        name: currentLabel.name,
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
    }
  };

  const handleDeleteLabel = (id: string) => {
    setLabels(labels.filter(label => label.id !== id));
  };

  const handleAddAttribute = () => {
    setIsAttributeModalVisible(true);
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

  const handleRemoveAttribute = (attrId: string) => {
    setCurrentLabel({
      ...currentLabel,
      attributes: currentLabel.attributes?.filter(attr => attr.id !== attrId) || []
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
    <div className="space-y-4">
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
          onClick={handleAddAttribute}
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
              <Tag color="blue" closable onClose={() => handleRemoveAttribute(attr.id)}>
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

  const labelsTabItems = [
    {
      key: 'raw',
      label: (
        <span>
          <EditOutlined style={{ marginRight: '6px' }} />
          Raw
        </span>
      ),
      children: (
        <div className="p-4">
          <TextArea
            rows={10}
            placeholder='[{"name": "person", "color": "#ff0000", "type": "rectangle", "attributes": []}]'
            style={{ fontFamily: 'monospace' }}
            value={JSON.stringify(labels, null, 2)}
            onChange={(e) => {
              try {
                const parsed = JSON.parse(e.target.value);
                setLabels(parsed);
              } catch (err) {
                // Invalid JSON, don't update
              }
            }}
          />
        </div>
      ),
    },
    {
      key: 'constructor',
      label: (
        <span>
          <PlusOutlined style={{ marginRight: '6px' }} />
          Constructor
        </span>
      ),
      children: <div className="p-4">{constructorContent}</div>,
    },
  ];

  return (
    <div className="p-8 flex justify-center" style={{ background: '#f0f2f5', minHeight: 'calc(100vh - 64px)' }}>
      <Card
        style={{
          width: '100%',
          maxWidth: 800,
          borderRadius: '8px',
          border: '1px solid #d9d9d9'
        }}
      >
        <h2 className="mb-6" style={{ fontSize: '24px', fontWeight: 600 }}>
          Create a new project
        </h2>

        <Form
          form={form}
          layout="vertical"
          initialValues={{ name: '' }}
        >
          <Form.Item
            label={<span><span className="text-red-500">* </span>Name</span>}
            name="name"
            rules={[{ required: true, message: 'Please enter a project name' }]}
          >
            <Input placeholder="Enter project name" size="large" />
          </Form.Item>

          <div className="mb-6">
            <label className="block mb-2 font-medium">Labels:</label>
            <Tabs items={labelsTabItems} defaultActiveKey="constructor" />
          </div>

          <Form.Item className="mb-0">
            <div className="flex justify-end gap-2">
              <Button type="primary" onClick={handleSubmitAndOpen}>
                Submit & Open
              </Button>
              <Button type="primary" onClick={handleSubmitAndContinue}>
                Submit & Continue
              </Button>
            </div>
          </Form.Item>
        </Form>
      </Card>

      {/* Attribute Modal */}
      <Modal
        title="Add an attribute"
        open={isAttributeModalVisible}
        onCancel={() => {
          setIsAttributeModalVisible(false);
          setCurrentAttribute({ name: '', type: 'select', values: [] });
          setAttributeValue('');
        }}
        onOk={handleSaveAttribute}
        okText="Save"
        okButtonProps={{ disabled: !currentAttribute.name || !currentAttribute.name.trim() }}
      >
        <div className="space-y-4">
          <div>
            <label className="block mb-2">Name:</label>
            <Input
              placeholder="Attribute name"
              value={currentAttribute.name}
              onChange={(e) => setCurrentAttribute({ ...currentAttribute, name: e.target.value })}
            />
          </div>
          
          <div>
            <label className="block mb-2">Type:</label>
            <Select
              value={currentAttribute.type}
              onChange={(value) => setCurrentAttribute({ ...currentAttribute, type: value })}
              style={{ width: '100%' }}
              options={[
                { value: 'select', label: 'Select (dropdown)' },
                { value: 'radio', label: 'Radio buttons' },
                { value: 'checkbox', label: 'Checkbox' },
                { value: 'number', label: 'Number' },
                { value: 'text', label: 'Text' },
              ]}
            />
          </div>

          {(currentAttribute.type === 'select' || currentAttribute.type === 'radio' || currentAttribute.type === 'checkbox') && (
            <div>
              <label className="block mb-2">Values:</label>
              <div className="flex gap-2 mb-2">
                <Input
                  placeholder="Enter a value"
                  value={attributeValue}
                  onChange={(e) => setAttributeValue(e.target.value)}
                  onPressEnter={handleAddAttributeValue}
                />
                <Button onClick={handleAddAttributeValue} icon={<PlusOutlined />}>
                  Add
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {currentAttribute.values?.map((value, index) => (
                  <Tag
                    key={index}
                    closable
                    onClose={() => handleRemoveAttributeValue(value)}
                  >
                    {value}
                  </Tag>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}