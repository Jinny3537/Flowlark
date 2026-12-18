import type { ReactNode } from 'react';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { safeReturn } from '../pages/workflowModel.js';

type PageHeaderProps = {
  title: string;
  description?: string;
  eyebrow?: string;
  backTo?: string;
  actions?: ReactNode;
};

export function PageHeader({ title, description, eyebrow, backTo, actions }: PageHeaderProps) {
  const navigate = useNavigate();
  const [params] = useSearchParams();

  return (
    <header className={`fl-page-head${backTo ? ' fl-page-head--with-back' : ''}`}>
      <div className="fl-page-heading">
        {backTo ? (
          <Button
            className="fl-back-button"
            type="text"
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate(safeReturn(params.get("returnTo")) || backTo)}
          >
            返回
          </Button>
        ) : null}
        {eyebrow ? <span className="fl-page-eyebrow">{eyebrow}</span> : null}
        <h1 className="fl-page-title">{title}</h1>
        {description ? <p className="fl-page-desc">{description}</p> : null}
      </div>
      {actions ? <div className="fl-page-actions">{actions}</div> : null}
    </header>
  );
}
