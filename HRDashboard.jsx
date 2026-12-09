import React from 'react';
import EmployeePermissionsReviewPanel from '../components/EmployeePermissionsReviewPanel';
import OfficialActivityPermissionsManager from '../components/OfficialActivityPermissionsManager';
import EmployeeScheduleSection from '../components/EmployeeScheduleSection';
import EmployeePermissionsSection from '../components/EmployeePermissionsSection';
import StaffDirectoryReadOnly from '../components/StaffDirectoryReadOnly';
import ReportsPage from './ReportsPage';

export default function HRDashboard({ activeTab = 'dashboard' }) {
  if (activeTab === 'official_activities') {
    return <OfficialActivityPermissionsManager mode="hr" />;
  }

  if (activeTab === 'schedules') {
    return <EmployeeScheduleSection adminMode readOnly />;
  }

  if (activeTab === 'my_permissions') {
    return <EmployeePermissionsSection />;
  }

  if (activeTab === 'employees') {
    return <StaffDirectoryReadOnly />;
  }

  if (activeTab === 'reports') {
    return <ReportsPage />;
  }

  // Default: 'dashboard' or 'employee_permissions'
  return <EmployeePermissionsReviewPanel stageMode="hr" />;
}
