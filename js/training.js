// 动态无氧 + 有氧减脂训练方案引擎
window.FitTraining = (function () {

  const EXERCISES = {
    gym: {
      push: [
        { name: '杠铃/史密斯卧推', target: '胸大肌 / 肱三头肌', sets: '4组 × 8~10次', rest: '90秒', tip: '沉肩收紧肩胛骨，下放控制2秒，保持减脂期力量不掉' },
        { name: '上斜哑铃推举', target: '上胸 / 三角肌前束', sets: '3组 × 10~12次', rest: '75秒', tip: '凳面30度角，顶峰不锁死肘关节' },
        { name: '坐姿哑铃推肩', target: '三角肌中前束', sets: '3组 × 10~12次', rest: '75秒', tip: '核心收紧不借力顶腰' },
        { name: '哑铃侧平举', target: '三角肌中束', sets: '4组 × 12~15次', rest: '60秒', tip: '微屈肘，小重量慢速控制，塑造肩线' },
        { name: '龙门架绳索下压', target: '肱三头肌', sets: '3组 × 12~15次', rest: '60秒', tip: '大臂贴紧躯干，底部充分伸直挤压' }
      ],
      pull: [
        { name: '高位下拉（宽握）', target: '背阔肌', sets: '4组 × 10~12次', rest: '75秒', tip: '手肘向下向后拉至锁骨，感受背部发力而非手臂硬拉' },
        { name: '坐姿器械划船', target: '中背部 / 菱形肌', sets: '4组 × 10~12次', rest: '75秒', tip: '挺胸收肩胛，顶峰停顿1秒' },
        { name: '直臂下压', target: '背阔肌下部', sets: '3组 × 12~15次', rest: '60秒', tip: '微屈膝俯身，保持手臂微弯弧线拉向大腿' },
        { name: '绳索面拉 (Face Pull)', target: '三角肌后束 / 上背', sets: '3组 × 15次', rest: '60秒', tip: '改善圆肩驼背，拉向额头方向' },
        { name: '哑铃交替弯举', target: '肱二头肌', sets: '3组 × 12次', rest: '60秒', tip: '避免身体晃动借力' }
      ],
      legs: [
        { name: '杠铃深蹲 / 哈克深蹲', target: '股四头肌 / 臀大肌', sets: '4组 × 8~10次', rest: '120秒', tip: '大肌群复合动作是减脂保肌与提升代谢的王牌' },
        { name: '罗马尼亚硬拉 (RDL)', target: '腘绳肌 / 臀部', sets: '4组 × 10~12次', rest: '90秒', tip: '屈髋向后推臀，保持背部绝对平直' },
        { name: '倒蹬机腿举 / 箭步蹲', target: '臀腿综合', sets: '3组 × 12次', rest: '75秒', tip: '膝盖对准脚尖方向，全脚掌发力' },
        { name: '坐姿腿屈伸 / 俯卧腿弯举', target: '大腿前后侧孤立', sets: '3组 × 12~15次', rest: '60秒', tip: '顶峰收缩1秒，强化线条感' },
        { name: '悬垂举腿 / 卷腹机', target: '核心腹肌', sets: '3组 × 15次', rest: '45秒', tip: '呼气时骨盆后倾卷动，不要甩腿' }
      ]
    },
    dumbbell: {
      push: [
        { name: '哑铃平板卧推 / 地板卧推', target: '胸大肌', sets: '4组 × 10~12次', rest: '75秒', tip: '手肘与躯干呈45~60度，避免耸肩' },
        { name: '标准俯卧撑 / 跪姿俯卧撑', target: '胸 / 三头 / 核心', sets: '3组 × 力竭前2次', rest: '60秒', tip: '身体呈一条直线，下放胸部贴近地面' },
        { name: '站姿/坐姿哑铃推肩', target: '肩部三角肌', sets: '4组 × 10~12次', rest: '75秒', tip: '收紧核心与臀部，垂直上推' },
        { name: '哑铃侧平举', target: '三角肌中束', sets: '4组 × 15次', rest: '45秒', tip: '肘部引领向上，高度不超过肩膀' },
        { name: '颈后单/双臂哑铃臂屈伸', target: '肱三头肌', sets: '3组 × 12~15次', rest: '60秒', tip: '大臂尽量贴近耳侧保持稳定' }
      ],
      pull: [
        { name: '单臂哑铃划船', target: '背阔肌', sets: '4组 × 10~12次/侧', rest: '60秒', tip: '向髋部方向拉起，而不是垂直拉向胸口' },
        { name: '俯身双臂哑铃划船', target: '整体背部厚度', sets: '4组 × 12次', rest: '75秒', tip: '躯干俯身约45度，核心紧绷护腰' },
        { name: '俯身哑铃飞鸟', target: '三角肌后束', sets: '3组 × 15次', rest: '60秒', tip: '轻重量感受后肩收缩，不耸肩' },
        { name: '弹力带高位下拉/面拉', target: '背阔肌 / 肩袖', sets: '3组 × 15次', rest: '45秒', tip: '动作末端停顿1秒强化控制' },
        { name: '哑铃锤式弯举', target: '肱二头肌 / 前臂', sets: '3组 × 12次', rest: '45秒', tip: '慢下快起，离心控制2秒' }
      ],
      legs: [
        { name: '高脚杯哑铃深蹲', target: '臀腿综合', sets: '4组 × 12~15次', rest: '90秒', tip: '双手捧哑铃于胸前，下蹲至大腿平行地面' },
        { name: '哑铃罗马尼亚硬拉', target: '臀大肌 / 大腿后侧', sets: '4组 × 12次', rest: '75秒', tip: '哑铃贴近小腿下滑，感受大腿后侧拉伸' },
        { name: '保加利亚分腿蹲', target: '臀腿塑形王牌', sets: '3组 × 10次/侧', rest: '75秒', tip: '重心略前倾更练臀，保持骨盆水平' },
        { name: '哑铃臀桥', target: '臀大肌', sets: '4组 × 15次', rest: '60秒', tip: '顶峰用力夹紧臀部停顿2秒' },
        { name: '平板支撑 + 死虫式', target: '深层核心', sets: '3组 × 45秒', rest: '45秒', tip: '下背部紧贴地面/不塌腰' }
      ]
    },
    home: {
      push: [
        { name: '标准/上斜俯卧撑', target: '胸大肌 / 三头肌', sets: '4组 × 10~15次', rest: '60秒', tip: '慢速下放2秒，控制发力' },
        { name: '派克俯卧撑 (Pike Push-up)', target: '肩部三角肌', sets: '3组 × 8~12次', rest: '75秒', tip: '身体呈倒V形，头顶向两手前方斜下点地' },
        { name: '板凳臂屈伸', target: '肱三头肌', sets: '3组 × 12~15次', rest: '60秒', tip: '肩部下沉不耸肩，手肘向后屈曲' },
        { name: '宽距俯卧撑', target: '胸肌外沿', sets: '3组 × 10~12次', rest: '60秒', tip: '手距略宽于肩，感受胸部拉伸' }
      ],
      pull: [
        { name: '毛巾俯卧划船 (地板拉背)', target: '背阔肌 / 上背', sets: '4组 × 15次', rest: '60秒', tip: '俯卧挺胸拉紧毛巾至锁骨，强烈挤压肩胛骨' },
        { name: '超人起飞 (Y-T-W 激活)', target: '竖脊肌 / 后肩', sets: '4组 × 12次', rest: '45秒', tip: '慢速抬起上半身与双臂，强化背肌耐力' },
        { name: '反向桌子支撑划船 / 门框划船', target: '中背部', sets: '4组 × 12次', rest: '60秒', tip: '保持核心收紧，胸部主动靠近支撑点' },
        { name: '平板支撑交替摸肩', target: '核心抗旋转', sets: '3组 × 20次', rest: '45秒', tip: '尽量保持骨盆不左右晃动' }
      ],
      legs: [
        { name: '自重深蹲（3秒离心控制）', target: '股四头肌 / 臀部', sets: '4组 × 15~20次', rest: '60秒', tip: '下蹲默数3秒，底部停顿1秒再起身，提高代谢压力' },
        { name: '交替后撤箭步蹲', target: '臀腿综合', sets: '4组 × 12次/侧', rest: '60秒', tip: '前脚全脚掌踩实，膝盖不过度内扣' },
        { name: '单腿臀桥', target: '臀大肌 / 腘绳肌', sets: '4组 × 12次/侧', rest: '60秒', tip: '单侧发力防止左右肌力不平衡' },
        { name: '靠墙静蹲', target: '股四头肌耐力', sets: '3组 × 45~60秒', rest: '60秒', tip: '大腿与地面平行，膝盖不超过脚尖过多' },
        { name: '仰卧卷腹 + 俄罗斯转体', target: '腹直肌 / 腹斜肌', sets: '3组 × 20次', rest: '45秒', tip: '匀速呼气发力' }
      ]
    }
  };

  function generatePlan(state, nutrition, trend, dietRecent) {
    const cfg = state.planConfig || { equipment: 'gym', daysPerWeek: 4, level: 'intermediate' };
    const eq = EXERCISES[cfg.equipment] || EXERCISES.gym;
    const days = Number(cfg.daysPerWeek) || 4;
    const isBeginner = cfg.level === 'beginner';

    // 根据体重趋势 & 饮食状态决定策略模式
    let mode = 'standard';
    let strategyTag = '标准减脂 · 先无氧后有氧';
    let rationale = '';
    let cardioMin = isBeginner ? 20 : 25;
    let hiitAllowed = false;

    if (trend.status === 'too_fast' || (dietRecent.activeDays >= 2 && dietRecent.proteinRate < 75)) {
      mode = 'muscle_protect';
      strategyTag = '保肌优先模式';
      cardioMin = 15;
      hiitAllowed = false;
      rationale = `检测到你近期${trend.status === 'too_fast' ? '体重下降偏快（警惕肌肉流失）' : '蛋白质摄入偏低'}。系统已自动下调有氧时长至 ${cardioMin} 分钟低强度稳态有氧（LISS），优先保证无氧抗阻力量，防止“掉肌肉、掉代谢”。`;
    } else if (trend.status === 'plateau' || trend.status === 'rebound' || (dietRecent.activeDays >= 2 && dietRecent.calDiff > 160)) {
      mode = 'fat_burn_boost';
      strategyTag = '破局燃脂模式';
      cardioMin = isBeginner ? 28 : 35;
      hiitAllowed = !isBeginner;
      rationale = `检测到你近期${trend.status === 'plateau' ? '体重趋于平台期' : trend.status === 'rebound' ? '体重小幅回升' : '饮食热量略高于目标'}。系统在保持力量抗阻的前提下，将有氧提升至 ${cardioMin} 分钟 Zone 2 燃脂心率（${nutrition.zone2Hr}）${hiitAllowed ? '，并在部分训练日加入 HIIT 提升练后持续燃脂效应（EPOC）' : ''}。`;
    } else {
      mode = 'standard';
      strategyTag = '黄金减脂塑形模式';
      cardioMin = isBeginner ? 20 : 25;
      hiitAllowed = false;
      rationale = `当前减脂节奏健康！采用“先无氧抗阻（35~45分钟）+ 后中低强度有氧（${cardioMin}分钟，心率 ${nutrition.zone2Hr}）”的科学结构：无氧先消耗肌糖原并发出保肌信号，随后的有氧能以更高比例直接氧化脂肪。`;
    }

    const cardioOptions = {
      gym: {
        liss: '跑步机爬坡快走（坡度 8~12%，速度 4.5~5.2 km/h）或 椭圆机 / 爬楼机',
        hiit: '划船机 / 动感单车 HIIT（冲刺 30秒 + 慢速恢复 60秒，循环 10~12 组）'
      },
      dumbbell: {
        liss: '室内快走/原地慢跑 / 轻度跳绳（间歇） / 户外快走',
        hiit: '波比跳简化版 + 高抬腿 + 开合跳 + 登山跑（各30秒，休30秒，4轮）'
      },
      home: {
        liss: '原地超慢跑 / 户外快走 / 低冲击有氧操（保护膝盖）',
        hiit: '开合跳 + 登山跑 + 深蹲跳/快速半蹲 + 高抬腿（各30秒，休30秒，4轮）'
      }
    };
    const cOpt = cardioOptions[cfg.equipment] || cardioOptions.gym;

    function buildCardio(isHiitDay) {
      if (isHiitDay && hiitAllowed) {
        return {
          type: 'HIIT 高强度间歇有氧',
          activity: cOpt.hiit,
          duration: '15~18 分钟（含热身放松）',
          heartRate: '冲刺期达最大心率 80~88%，恢复期回落至 65%',
          timing: '安排在无氧训练结束后，或与下肢力量错开日进行',
          estBurn: 190
        };
      }
      return {
        type: 'Zone 2 中低强度稳态有氧 (LISS)',
        activity: cOpt.liss,
        duration: `${cardioMin} 分钟`,
        heartRate: `目标燃脂心率：${nutrition.zone2Hr}（微喘但能完整说话）`,
        timing: '紧接无氧抗阻后立即进行，燃脂效率最高且不伤肌肉',
        estBurn: Math.round(cardioMin * 8.5)
      };
    }

    // 组装不同周频率的分化日程
    let schedule = [];
    if (days === 3) {
      schedule = [
        {
          dayTitle: 'Day 1 · 全身推 + 臀腿 A',
          focus: '胸 / 肩 / 股四头肌',
          strengthMin: 40,
          exercises: [eq.legs[0], eq.push[0], eq.push[2], eq.legs[2], eq.push[4]],
          cardio: buildCardio(false)
        },
        {
          dayTitle: 'Day 2 · 全身拉 + 后链 B',
          focus: '背部 / 腘绳肌 / 核心',
          strengthMin: 40,
          exercises: [eq.legs[1], eq.pull[0], eq.pull[1], eq.pull[3], eq.legs[4]],
          cardio: buildCardio(true)
        },
        {
          dayTitle: 'Day 3 · 全身代谢强化 C',
          focus: '全肌群保肌 + 燃脂',
          strengthMin: 38,
          exercises: [eq.push[1], eq.pull[2], eq.legs[3], eq.push[3], eq.pull[4]],
          cardio: buildCardio(false)
        }
      ];
    } else if (days === 4) {
      schedule = [
        {
          dayTitle: 'Day 1 · 上肢推（胸/肩/三头）',
          focus: '上肢推力肌群',
          strengthMin: 40,
          exercises: eq.push,
          cardio: buildCardio(false)
        },
        {
          dayTitle: 'Day 2 · 下肢臀腿 + 核心',
          focus: '下肢大肌群（高代谢消耗）',
          strengthMin: 45,
          exercises: eq.legs,
          cardio: {
            type: '练腿日温和有氧（防过度疲劳）',
            activity: cOpt.liss,
            duration: `${Math.max(15, cardioMin - 5)} 分钟`,
            heartRate: `轻松燃脂区：${nutrition.zone2Hr}`,
            timing: '下肢力量消耗极大，结束后慢走/椭圆机放松排酸即可',
            estBurn: Math.round(Math.max(15, cardioMin - 5) * 7.5)
          }
        },
        {
          dayTitle: 'Day 3 · 上肢拉（背/后肩/二头）',
          focus: '背部塑形与体态改善',
          strengthMin: 40,
          exercises: eq.pull,
          cardio: buildCardio(true)
        },
        {
          dayTitle: 'Day 4 · 全身复合 + 核心燃脂',
          focus: '复合动作保肌 + 专项燃脂',
          strengthMin: 35,
          exercises: [eq.legs[0], eq.push[0], eq.pull[0], eq.legs[1], eq.legs[4]],
          cardio: buildCardio(false)
        }
      ];
    } else {
      schedule = [
        {
          dayTitle: 'Day 1 · 推日（胸/肩前中束/三头）',
          focus: '推力分化',
          strengthMin: 42,
          exercises: eq.push,
          cardio: buildCardio(false)
        },
        {
          dayTitle: 'Day 2 · 拉日（背阔/后肩/二头）',
          focus: '拉力分化',
          strengthMin: 42,
          exercises: eq.pull,
          cardio: buildCardio(false)
        },
        {
          dayTitle: 'Day 3 · 臀腿与核心日',
          focus: '下肢与核心',
          strengthMin: 45,
          exercises: eq.legs,
          cardio: {
            type: '低冲击恢复有氧',
            activity: cOpt.liss,
            duration: '15~20 分钟',
            heartRate: `轻松区间：${nutrition.zone2Hr}`,
            timing: '练腿后低强度排酸',
            estBurn: 140
          }
        },
        {
          dayTitle: 'Day 4 · 上肢综合 + HIIT/燃脂',
          focus: '上肢肌耐力 + 额外燃脂',
          strengthMin: 35,
          exercises: [eq.push[1], eq.pull[1], eq.push[3], eq.pull[3], eq.push[4]],
          cardio: buildCardio(true)
        },
        {
          dayTitle: 'Day 5 · 下肢后链 + 稳态有氧',
          focus: '臀大肌 / 核心 / 持久燃脂',
          strengthMin: 35,
          exercises: [eq.legs[1], eq.legs[2], eq.legs[3], eq.legs[4]],
          cardio: buildCardio(false)
        }
      ];
    }

    // 新手降低组数压力
    if (isBeginner) {
      schedule = schedule.map(d => ({
        ...d,
        exercises: d.exercises.slice(0, 4).map(e => ({
          ...e,
          sets: e.sets.replace('4组', '3组')
        }))
      }));
    }

    return {
      mode,
      strategyTag,
      rationale,
      schedule
    };
  }

  return { generatePlan };
})();
