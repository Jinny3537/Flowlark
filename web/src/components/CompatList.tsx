import { Empty, Pagination, Skeleton, Spin } from 'antd';
import type { Key, ReactNode } from 'react';
import { Fragment, useEffect, useMemo, useState } from 'react';

type ListLocale = {
  emptyText?: ReactNode;
};

type ListPagination = {
  pageSize?: number;
  showSizeChanger?: boolean;
  hideOnSinglePage?: boolean;
};

type CompatListProps<T> = {
  className?: string;
  dataSource?: T[];
  loading?: boolean;
  locale?: ListLocale;
  pagination?: false | ListPagination;
  renderItem?: (item: T, index: number) => ReactNode;
  rowKey?: string | ((item: T) => Key);
  size?: 'small' | 'default' | 'large';
};

type CompatListItemProps = {
  actions?: ReactNode[];
  children?: ReactNode;
  className?: string;
  extra?: ReactNode;
};

type CompatListMetaProps = {
  description?: ReactNode;
  title?: ReactNode;
};

function listKey<T>(item: T, index: number, rowKey?: CompatListProps<T>['rowKey']) {
  if (typeof rowKey === 'function') return rowKey(item);
  if (typeof rowKey === 'string' && item && typeof item === 'object' && rowKey in item) {
    return String((item as Record<string, unknown>)[rowKey]);
  }
  return index;
}

function CompatList<T>({
  className,
  dataSource = [],
  loading = false,
  locale,
  pagination = false,
  renderItem,
  rowKey,
  size = 'default',
}: CompatListProps<T>) {
  const pageSize = pagination && pagination.pageSize ? pagination.pageSize : dataSource.length;
  const [page, setPage] = useState(1);
  const pageCount = pageSize ? Math.ceil(dataSource.length / pageSize) : 1;

  useEffect(() => {
    setPage((current) => Math.min(current, Math.max(1, pageCount)));
  }, [pageCount]);

  const visibleItems = useMemo(() => {
    if (!pagination || !pageSize) return dataSource;
    return dataSource.slice((page - 1) * pageSize, page * pageSize);
  }, [dataSource, page, pageSize, pagination]);

  const paginationVisible = Boolean(pagination) && pageCount > 1;
  const hidePagination = pagination && pagination.hideOnSinglePage && pageCount <= 1;

  return (
    <div className={`ant-list ant-list-${size}${className ? ` ${className}` : ''}`}>
      {loading ? (
        <div className="ant-list-loading" aria-label="正在加载列表">
          <Spin indicator={<Skeleton active paragraph={{ rows: 2 }} />} />
        </div>
      ) : visibleItems.length ? (
        visibleItems.map((item, index) => (
          <Fragment key={listKey(item, (page - 1) * pageSize + index, rowKey)}>
            {renderItem?.(item, (page - 1) * pageSize + index)}
          </Fragment>
        ))
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={locale?.emptyText || '暂无数据'} />
      )}
      {paginationVisible && !hidePagination ? (
        <Pagination
          current={page}
          pageSize={pageSize}
          total={dataSource.length}
          showSizeChanger={pagination?.showSizeChanger}
          onChange={setPage}
        />
      ) : null}
    </div>
  );
}

CompatList.Item = function CompatListItem({ actions, children, className, extra }: CompatListItemProps) {
  return (
    <div className={`ant-list-item${className ? ` ${className}` : ''}`}>
      <div className="ant-list-item-content">{children}</div>
      {extra ? <div className="ant-list-item-extra">{extra}</div> : null}
      {actions?.length ? <ul className="ant-list-item-action">{actions.map((action, index) => <li key={index}>{action}</li>)}</ul> : null}
    </div>
  );
};

CompatList.Item.Meta = function CompatListMeta({ description, title }: CompatListMetaProps) {
  return (
    <div className="ant-list-item-meta">
      <div className="ant-list-item-meta-content">
        {title ? <div className="ant-list-item-meta-title">{title}</div> : null}
        {description ? <div className="ant-list-item-meta-description">{description}</div> : null}
      </div>
    </div>
  );
};

export { CompatList };
