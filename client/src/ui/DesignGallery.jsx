import React from 'react';
import TopBar from './TopBar';
import Button from './Button';
import FormField from './FormField';
import Checkbox from './Checkbox';
import Switch from './Switch';
import Pagination from './Pagination';
import Banner from './Banner';
import Toast from './Toast';
import Dialog from './Dialog';
import Tabs from './Tabs';
import Pill from './Pill';
import Skeleton from './Skeleton';
import Container from './Container';
import Stack from './Stack';
import Cluster from './Cluster';

export default function DesignGallery() {
  return (
    <div style={{ background: 'var(--color-paper, #FEFDFB)', minHeight: '100vh', color: 'var(--color-ink, #0D0D0D)' }}>
      <TopBar />
      <main style={{ paddingBottom: '80px', maxWidth: '1160px', margin: '0 auto', paddingLeft: '24px', paddingRight: '24px' }}>
        <h1 style={{ fontSize: '34px', margin: '40px 0 0', fontWeight: 700 }}>Component states</h1>

        <h2 style={{ fontSize: '23px', margin: '48px 0 12px' }}>Buttons</h2>
        <Cluster gap="16">
          <Button variant="primary">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button variant="primary" disabled>Disabled</Button>
          <Button variant="primary" loading>Saving</Button>
        </Cluster>

        <h2 style={{ fontSize: '23px', margin: '48px 0 12px' }}>Fields</h2>
        <Cluster gap="24" align="flex-start">
          <div style={{ width: '260px' }}>
            <FormField label="Default" id="field-default">
              <input id="field-default" className="ctl" placeholder="Placeholder" defaultValue="" />
            </FormField>
          </div>
          <div style={{ width: '260px' }}>
            <FormField label="Focus" id="field-focus">
              <input id="field-focus" className="ctl focus" defaultValue="Typing" />
            </FormField>
          </div>
          <div style={{ width: '260px' }}>
            <FormField label="Error" id="field-err" error="Say what is wrong.">
              <input id="field-err" className="ctl" defaultValue="bad" />
            </FormField>
          </div>
          <div style={{ width: '260px' }}>
            <FormField label="Disabled" id="field-dis">
              <input id="field-dis" className="ctl dis" disabled defaultValue="Locked" />
            </FormField>
          </div>
        </Cluster>

        <h2 style={{ fontSize: '23px', margin: '48px 0 12px' }}>Choices</h2>
        <Cluster gap="32" align="center">
          <Checkbox id="field-chk">Checkbox</Checkbox>
          <Switch id="field-sw-off" checked={false} />
          <Switch id="field-sw-on" checked={true} />
          <Pagination currentPage={2} totalPages={3} />
        </Cluster>

        <h2 style={{ fontSize: '23px', margin: '48px 0 12px' }}>Banners and toast</h2>
        <Stack gap="12" style={{ maxWidth: '640px' }}>
          <Banner variant="info">Registration closes on 12 March at 18:00 IST.</Banner>
          <Banner variant="success">Event published.</Banner>
          <Banner variant="error">Payment failed. You were not charged. Try again or use another method.</Banner>
          <Toast>Registration cancelled.</Toast>
        </Stack>

        <h2 style={{ fontSize: '23px', margin: '48px 0 12px' }}>Dialog</h2>
        <div style={{ maxWidth: '440px' }}>
          <div style={{ background: 'var(--color-paper, #FEFDFB)', border: '1px solid var(--color-rule, #DBDBD8)', borderRadius: '12px', padding: '24px', boxShadow: 'var(--shadow-float)' }}>
            <h3 style={{ fontSize: '19px', fontWeight: 700, margin: '0 0 8px' }}>Cancel this event?</h3>
            <p style={{ margin: '0 0 20px', fontSize: '15px', color: 'var(--color-ink-2)' }}>
              Everyone registered will be notified. This cannot be undone.
            </p>
            <Cluster gap="8" justify="flex-end">
              <Button variant="secondary">Keep event</Button>
              <Button variant="danger">Cancel event</Button>
            </Cluster>
          </div>
        </div>

        <h2 style={{ fontSize: '23px', margin: '48px 0 12px' }}>Tabs, state pills, skeleton</h2>
        <Tabs
          tabs={[
            { id: 'details', label: 'Details' },
            { id: 'agenda', label: 'Agenda' },
            { id: 'announcements', label: 'Announcements' },
          ]}
          activeId="details"
        />

        <Cluster gap="12" style={{ marginBottom: '24px' }}>
          <Pill variant="in">Registered</Pill>
          <Pill variant="neutral">12 spots left</Pill>
          <Pill variant="out">Full</Pill>
          <Pill variant="on">Next</Pill>
          <Pill variant="danger">Cancelled</Pill>
        </Cluster>

        <div style={{ maxWidth: '420px' }}>
          <Skeleton height={20} width="60%" style={{ marginBottom: '10px' }} />
          <Skeleton height={14} width="100%" style={{ marginBottom: '10px' }} />
          <Skeleton height={14} width="80%" />
        </div>
      </main>
    </div>
  );
}

