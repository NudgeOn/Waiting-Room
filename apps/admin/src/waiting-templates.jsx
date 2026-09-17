// SPDX-License-Identifier: Apache-2.0
import React from 'react';
import {WAITING_TEMPLATES} from './waiting-templates.js';
import './waiting-templates.css';
export default function TemplatePicker({value,onChange,disabled=false}){
  return <fieldset className="template-picker" disabled={disabled}><legend>대기 화면 디자인</legend><div className="template-options">{WAITING_TEMPLATES.map(item=><label className="template-option" key={item.id} data-selected={value===item.id}>
    <input type="radio" name="templateId" value={item.id} checked={value===item.id} onChange={()=>onChange(item.id)}/>
    <span className="template-art" data-template={item.id} aria-hidden="true"><span className="template-art-heading"/><span className="template-art-card"><i/><b>124</b><i/></span></span>
    <span className="template-name">{item.name} · {item.label}</span><span className="template-description">{item.description}</span><span className="template-selected">{value===item.id?'선택됨':'선택하기'}</span>
  </label>)}</div></fieldset>;
}
