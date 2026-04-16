'use client';

interface BasicInfoFormProps {
  formData: {
    employeeName: string;
    department: string;
    position: string;
    joinDate: string;
    interviewDate: string;
    interviewer: string;
  };
  disabled?: boolean;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export function BasicInfoForm({ formData, disabled = false, onChange }: BasicInfoFormProps) {
  return (
    <div className="tab-content active">
      <div className="basic-info-content">
        <div className="form-group">
          <label>访谈日期</label>
          <input
            type="date"
            id="interviewDate"
            value={formData.interviewDate}
            disabled={disabled}
            onChange={onChange}
          />
        </div>
        <div className="form-group">
          <label>员工姓名</label>
          <input
            type="text"
            id="employeeName"
            value={formData.employeeName}
            disabled={disabled}
            onChange={onChange}
            placeholder={disabled ? undefined : '请输入员工姓名'}
          />
        </div>
        <div className="form-group">
          <label>所属部门</label>
          <input
            type="text"
            id="department"
            value={formData.department}
            disabled={disabled}
            onChange={onChange}
            placeholder={disabled ? undefined : '请输入部门'}
          />
        </div>
        <div className="form-group">
          <label>职位/岗位</label>
          <input
            type="text"
            id="position"
            value={formData.position}
            disabled={disabled}
            onChange={onChange}
            placeholder={disabled ? undefined : '请输入职位'}
          />
        </div>
        <div className="form-group">
          <label>入职时间</label>
          <input
            type="date"
            id="joinDate"
            value={formData.joinDate}
            disabled={disabled}
            onChange={onChange}
          />
        </div>
        <div className="form-group">
          <label>访谈人</label>
          <input
            type="text"
            id="interviewer"
            value={formData.interviewer}
            disabled={disabled}
            onChange={onChange}
            placeholder={disabled ? undefined : '请输入访谈人'}
          />
        </div>
      </div>
    </div>
  );
}
