export interface DemoDatasetSeed {
  name: string;
  description: string;
  category: 'Education' | 'Sales' | 'HR';
  filename: string;
  csvContent: string;
}

function buildEducationCsv(): string {
  const headers = [
    'Student_ID',
    'Department',
    'Semester',
    'Attendance_Pct',
    'Math_Score',
    'Science_Score',
    'English_Score',
    'Projects_Completed',
    'Internship',
    'CGPA',
    'Placement_Status',
    'Package_LPA',
  ];
  const depts = ['Computer Science', 'Data Science', 'Electronics', 'Mechanical', 'Information Tech'];
  const rows: string[][] = [];

  for (let i = 1; i <= 120; i++) {
    const dept = depts[(i * 3) % depts.length];
    const sem = 6 + (i % 3);
    const baseAbility = 58 + ((i * 17) % 38);
    const attendance = Math.min(99, Math.max(48, Math.round(baseAbility * 0.92 + ((i * 7) % 15))));
    const math = Math.min(100, Math.max(32, Math.round(baseAbility + ((i * 5) % 14) - 6)));
    const science = Math.min(100, Math.max(35, Math.round(baseAbility + ((i * 11) % 12) - 5)));
    const english = Math.min(98, Math.max(40, Math.round(baseAbility * 0.9 + ((i * 3) % 16))));
    const projects = Math.min(8, Math.max(1, Math.round((baseAbility - 45) / 8)));
    const internship = baseAbility + attendance * 0.1 > 78 ? 'Yes' : 'No';
    const cgpaNum = Number(
      Math.min(9.9, Math.max(4.8, (math + science + english) / 30 + (internship === 'Yes' ? 0.55 : 0))).toFixed(2)
    );
    const placed = cgpaNum >= 7.2 && attendance >= 72 ? 'Placed' : 'Seeking';
    const pkg =
      placed === 'Placed'
        ? Number((4.5 + (cgpaNum - 7.0) * 3.4 + (dept === 'Computer Science' || dept === 'Data Science' ? 2.1 : 0.4)).toFixed(2))
        : 0;

    // Deliberate realistic data quality imperfections for EDA & Cleaning Studio
    const attendanceCell = i === 14 || i === 57 || i === 93 ? '' : String(attendance);
    const mathCell = i === 28 || i === 81 ? '' : String(math);
    const pkgCell = i === 42 ? '34.5' : String(pkg); // deliberate outlier

    rows.push([
      `STU-${String(1000 + i)}`,
      dept,
      `Sem ${sem}`,
      attendanceCell,
      mathCell,
      String(science),
      String(english),
      String(projects),
      internship,
      String(cgpaNum),
      placed,
      pkgCell,
    ]);
  }
  // Add 2 duplicate rows to demonstrate duplicate detection & removal
  rows.push([...rows[4]]);
  rows.push([...rows[19]]);

  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

function buildSalesCsv(): string {
  const headers = [
    'Order_ID',
    'Month',
    'Region',
    'Category',
    'Customer_Segment',
    'Units_Sold',
    'Unit_Price',
    'Discount_Pct',
    'Revenue',
    'Profit',
  ];
  const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'];
  const regions = ['North America', 'Europe', 'Asia Pacific', 'Latin America'];
  const categories = ['Cloud Software', 'Enterprise Hardware', 'Analytics Licenses', 'Advisory Services'];
  const segments = ['Enterprise', 'Mid-Market', 'SMB'];
  const rows: string[][] = [];

  for (let i = 1; i <= 100; i++) {
    const monthIdx = (i - 1) % months.length;
    const month = months[monthIdx];
    const region = regions[(i * 3) % regions.length];
    const cat = categories[(i * 5) % categories.length];
    const seg = segments[(i * 2) % segments.length];
    const seasonalFactor = 1 + monthIdx * 0.06;
    const units = Math.round((8 + ((i * 7) % 35)) * seasonalFactor);
    const unitPrice =
      cat === 'Enterprise Hardware'
        ? 850
        : cat === 'Cloud Software'
          ? 420
          : cat === 'Analytics Licenses'
            ? 310
            : 260;
    const discount = seg === 'Enterprise' ? 12 : seg === 'Mid-Market' ? 8 : 4;
    const revenue = Number((units * unitPrice * (1 - discount / 100)).toFixed(2));
    const marginRate = cat === 'Cloud Software' ? 0.44 : cat === 'Analytics Licenses' ? 0.39 : cat === 'Advisory Services' ? 0.31 : 0.22;
    const profit = Number((revenue * marginRate).toFixed(2));

    const discountCell = i === 17 || i === 64 ? '' : String(discount);

    rows.push([
      `ORD-${5000 + i}`,
      month,
      region,
      cat,
      seg,
      String(units),
      String(unitPrice),
      discountCell,
      String(revenue),
      String(profit),
    ]);
  }
  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

function buildHrCsv(): string {
  const headers = [
    'Employee_ID',
    'Department',
    'Role_Level',
    'Tenure_Years',
    'Monthly_Salary',
    'Job_Satisfaction',
    'Work_Life_Balance',
    'Overtime',
    'Performance_Rating',
    'Attrition',
  ];
  const depts = ['Engineering', 'Product', 'Sales', 'Operations', 'People Ops', 'Finance'];
  const levels = ['Junior', 'Mid', 'Senior', 'Lead'];
  const rows: string[][] = [];

  for (let i = 1; i <= 90; i++) {
    const dept = depts[(i * 2) % depts.length];
    const level = levels[(i * 3) % levels.length];
    const tenure = Number((0.5 + ((i * 11) % 95) / 10).toFixed(1));
    const baseSalary = level === 'Lead' ? 11500 : level === 'Senior' ? 9200 : level === 'Mid' ? 6800 : 4900;
    const salary = Math.round(baseSalary + (dept === 'Engineering' ? 1100 : 300) + ((i * 19) % 800));
    const satisfaction = 1 + ((i * 7) % 5);
    const wlb = 1 + ((i * 5) % 4);
    const overtime = satisfaction <= 2 || (i % 4 === 0) ? 'Yes' : 'No';
    const rating = Number((2.8 + ((i * 9) % 22) / 10).toFixed(1));
    const attrition = overtime === 'Yes' && satisfaction <= 2 ? 'Yes' : 'No';

    const satCell = i === 12 || i === 49 ? '' : String(satisfaction);

    rows.push([
      `EMP-${200 + i}`,
      dept,
      level,
      String(tenure),
      String(salary),
      satCell,
      String(wlb),
      overtime,
      String(rating),
      attrition,
    ]);
  }
  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function getDemoDatasets(): DemoDatasetSeed[] {
  return [
    {
      name: 'Education Analytics (Student Performance & Placement)',
      description:
        'Recommended demonstration dataset covering attendance, subject-wise marks, project work, internships, CGPA, and campus placement outcomes.',
      category: 'Education',
      filename: 'education_analytics_demo.csv',
      csvContent: buildEducationCsv(),
    },
    {
      name: 'Sales Analytics (Regional Revenue & Margins)',
      description:
        'Multi-region B2B software and hardware revenue, customer segments, discount rates, and monthly profit performance.',
      category: 'Sales',
      filename: 'sales_analytics_demo.csv',
      csvContent: buildSalesCsv(),
    },
    {
      name: 'HR Analytics (Workforce Satisfaction & Attrition)',
      description:
        'Department distribution, compensation tiers, tenure, overtime workload, job satisfaction, and employee attrition.',
      category: 'HR',
      filename: 'hr_analytics_demo.csv',
      csvContent: buildHrCsv(),
    },
  ];
}
