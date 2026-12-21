window.__ModuleLoader__.load({
  id: 'dsh-course-replay-notes',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'dsh-course-replay-notes'
    const API = '/api/course-replay-notes'

    const ZH = {
      'app.title': '回放提纲',
      'app.subtitle': '把课堂回放的 PPT 画面，整理成可回查的考前复习笔记。',
      'app.badge': '仅 PPT 画面',
      'app.loading': '正在连接回放提纲服务…',
      'app.loadFailed': '暂时无法读取插件状态',
      'app.retry': '重试',
      'app.model': '当前模型',
      'app.modelPending': '正在读取模型信息',
      'app.modelUnavailable': '模型尚未就绪',
      'settings.label': '保存到工作区',
      'settings.save': '保存位置',
      'settings.saving': '保存中…',
      'settings.saved': 'Markdown 的保存位置已更新。',
      'settings.hint': '填写工作区内的相对文件夹',
      'import.title': '选择一节课的 MP4',
      'import.desc': '从本地选择视频，先提取 PPT 画面并由你确认，再调用模型生成提纲。',
      'import.choose': '选择视频所在文件夹',
      'import.rescan': '重新选择文件夹',
      'import.choosing': '正在读取文件夹…',
      'import.scanning': '正在查找 MP4…',
      'import.dirLabel': '当前文件夹',
      'import.count': '个 MP4',
      'import.emptyTitle': '这个文件夹里没有 MP4',
      'import.emptyDesc': '请选择下载好的课堂视频所在的文件夹。也可以把视频移动到单独文件夹后再选。',
      'import.pickOne': '选择要整理的视频',
      'import.start': '开始提取画面',
      'import.starting': '正在创建任务…',
      'import.privacy': '视频只在本机读取，不读取声音；确认画面前不会调用模型。',
      'import.catTip': '使用 Cat-Catch 等工具下载为单个 MP4 后，直接选择它所在的文件夹即可。',
      'import.defaultFolderHint': '默认自动读取「下载」文件夹，可在 DSH「设置 → 回放提纲」中更换。',
      'import.noPicker': '当前界面没有提供文件夹选择器，请确认在 DSH 桌面端中打开。',
      'import.orPath': '或直接指定文件夹',
      'import.pathPlaceholder': '粘贴 MP4 所在文件夹的完整路径',
      'import.readPath': '读取',
      'history.title': '最近任务',
      'history.open': '查看',
      'history.slides': '张课件画面',
      'history.created': '创建于',
      'job.back': '导入其他视频',
      'job.duration': '时长',
      'job.size': '文件大小',
      'job.videoInfo': '本地 MP4',
      'confirm.title': '确认提取到的 PPT 画面',
      'confirm.found': '已找到',
      'confirm.distinct': '张有效画面。请先浏览并确认，再生成提纲。',
      'confirm.help': '已忽略右上角课堂画中画的动态变化，并过滤短暂过渡帧。PPT 分步动画可能产生多张相似画面，可取消勾选不需要的中间状态；只保留你希望用于复习的内容。',
      'confirm.selectAll': '全选',
      'confirm.clearAll': '取消全选',
      'confirm.keep': '已保留',
      'confirm.of': '/',
      'confirm.slide': '张',
      'confirm.course': '课程名称',
      'confirm.coursePlaceholder': '例如：军事理论',
      'confirm.lecture': '讲次或主题',
      'confirm.lecturePlaceholder': '例如：第7–8节 毛泽东军事思想',
      'confirm.naming': '用于笔记标题和 Markdown 文件名，可留空使用默认值。',
      'confirm.output': '将保存到工作区',
      'confirm.generate': '确认并生成提纲',
      'confirm.generating': '正在提交…',
      'confirm.none': '请至少保留一张 PPT 画面。',
      'confirm.zeroSlides': '这次没有提取到可用的 PPT 画面，无法生成提纲。可以重新提取，或返回导入其他视频。',
      'confirm.modelUnavailable': '当前没有可用的 DSH 模型，暂时不能生成。请先在 DSH 中完成模型配置，再回到这里重试。',
      'confirm.draftSaved': '选择与标题会自动保存为草稿',
      'confirm.draftError': '草稿暂未保存：',
      'progress.extractingTitle': '正在提取 PPT 画面',
      'progress.generatingTitle': '正在生成考前提纲',
      'progress.localNote': '画面提取完全在本机进行，还没有调用模型。',
      'progress.modelNote': '正在使用 DSH 当前配置的模型与额度。',
      'progress.cancel': '取消任务',
      'progress.cancelling': '正在取消…',
      'progress.wait': '请保持 DSH 打开；可以切换到其他会话，任务会在后台继续。',
      'error.extractTitle': '提取画面没有完成',
      'error.generateTitle': '生成提纲没有完成',
      'error.retryExtract': '重新提取画面',
      'error.retryGenerate': '返回画面确认并重试',
      'error.keepCaches': '已成功识别的画面会保留缓存，重试时不必重新调用模型。',
      'error.hintExtract': '本次提取已停止。可以查看失败原因后重新提取，或返回导入其他视频。',
      'error.hintGenerate': '本次生成已停止，不会继续在后台运行。确认原因后可使用下方按钮重试。',
      'error.back': '返回导入',
      'result.successTitle': '复习提纲已生成',
      'result.successDesc': '已保存为工作区内的 Markdown 文件。',
      'result.location': '保存位置',
      'result.copyMd': '复制 Markdown',
      'result.copiedMd': '已复制 Markdown',
      'result.copyPath': '复制完整路径',
      'result.copiedPath': '已复制路径',
      'result.preview': 'Markdown 预览',
      'result.slides': '张已确认画面',
      'result.characters': '字符',
      'result.model': '生成模型',
      'result.adjust': '调整画面或标题后重新生成',
      'result.newOne': '再整理另一节课',
      'result.copyFailed': '复制失败，请手动选择文本复制。',
      'result.noNote': '后台找不到这份 Markdown 的内容，可能任务文件已被外部清理。可以重新生成。',
      'delete.action': '删除任务',
      'delete.confirm': '删除这个任务及其截图缓存？已保存到工作区的 Markdown 会保留。',
      'delete.done': '任务记录和缓存已删除，已保存的 Markdown 不受影响。',
      'job.notFound': '没有找到这个任务。',
      'status.extracting': '正在提取画面',
      'status.awaiting_confirmation': '等待你确认',
      'status.generating': '正在生成',
      'status.done': '已完成',
      'status.failed': '未完成',
      'common.processing': '处理中…',
      'job.loading': '正在读取任务…',
      'app.badgeV2': 'OCR 分流 · 双模型',
      'settings.outputWorkspace': '默认保存工作区',
      'settings.folder': '保存文件夹',
      'settings.runtimeWorkspace': '运行数据工作区',
      'settings.runtimeHint': '任务、截图、OCR 与模型缓存存放在该工作区的 .course-replay-notes 中；更换后显示对应工作区的历史任务。',
      'settings.profiles': '课程方案',
      'settings.profilesCount': '份',
      'settings.modelsTitle': '模型槽位',
      'settings.modelsHint': '模型清单来自 DSH；只影响本插件，不修改 DSH 的全局默认模型。',
      'settings.modelsPanel': '模型与方案',
      'common.expand': '展开',
      'common.collapse': '收起',
      'import.selectedLabel': '已选择',
      'import.noneSelected': '尚未选择视频',
      'settings.navLabel': '回放提纲',
      'settings.movedHint': '工作区绑定、保存文件夹和默认 MP4 文件夹已移至 DSH「设置 → 回放提纲」。',
      'settings.pageIntro': '管理回放提纲的工作区绑定、笔记保存目录与默认视频来源。模型槽位和课程方案仍在回放提纲面板中管理。',
      'settings.workspaceTitle': '工作区绑定',
      'settings.outputHint': '未命中课程方案时，笔记保存到此工作区的「保存文件夹／课程名」。每门课程方案也可以单独绑定其他保存位置。',
      'settings.runtimeRowHint': '任务、截图、OCR 和模型缓存保存在该工作区的 .course-replay-notes 中。切换后显示该工作区的历史任务；运行中的任务不能切换。',
      'settings.videoTitle': '默认 MP4 文件夹',
      'settings.videoLabel': '文件夹完整路径',
      'settings.videoHint': '打开回放提纲时自动读取该文件夹下的 MP4，不必每次重新选择。只读取该文件夹当前层级中的 .mp4 文件。',
      'settings.saveVideo': '保存视频文件夹',
      'settings.resetDownloads': '恢复下载文件夹',
      'settings.videoSaved': '默认 MP4 文件夹已保存，回放提纲面板会自动读取它。',
      'settings.workspaceSaved': '工作区绑定与默认保存目录已保存。',
      'settings.loading': '正在读取回放提纲设置…',
      'settings.suggestedTag': '系统下载文件夹',
      'settings.configSaved': '设置已保存。',
      'settings.workspaceUnavailable': '工作区不可用',
      'model.text': '文字整理模型',
      'model.vision': '图表公式复核模型',
      'model.textHint': '直接接收原始 OCR，清理、去重并生成提纲',
      'model.visionHint': '仅复核自动标记的图片、图表、公式等页面',
      'model.follow': '跟随 DSH 当前模型',
      'model.reasoning': '推理强度',
      'model.noImage': '不支持图片',
      'model.unavailable': '当前不可用',
      'profiles.title': '课程方案管理',
      'profiles.subtitle': '每门课可绑定不同的提示词、保存工作区、文件夹和看图策略。未命中时使用默认通用规则。',
      'profiles.new': '新建课程方案',
      'profiles.edit': '编辑',
      'profiles.delete': '删除',
      'profiles.save': '保存方案',
      'profiles.saving': '正在保存方案…',
      'profiles.cancel': '取消',
      'profiles.name': '课程名称',
      'profiles.namePlaceholder': '例如：中国近现代史纲要',
      'profiles.aliases': '别名（可选）',
      'profiles.aliasesPlaceholder': '用逗号分隔，例如：形式与政策',
      'profiles.aliasesHint': '匹配时不区分大小写，并忽略空格与常见分隔符。',
      'profiles.workspace': '保存到工作区',
      'profiles.folder': '课程文件夹',
      'profiles.policy': '看图策略',
      'profiles.policyAuto': '自动混合（推荐）',
      'profiles.policyAll': '逐页视觉复核',
      'profiles.policyText': '仅文字整理（不调用视觉模型）',
      'profiles.instructions': '课程重点提示词',
      'profiles.instructionsPlaceholder': '说明这门课希望突出、保留或忽略的内容；没有对应要求时留空即可。',
      'profiles.instructionsHint': '只调整重点取舍与呈现，不能覆盖真实性规则；未匹配方案时使用默认提示词。',
      'profiles.saved': '课程方案已保存，后续任务将使用新配置。',
      'profiles.deleted': '课程方案已删除。',
      'profiles.confirmDelete': '删除这个课程方案？已生成的笔记和已有任务不会受影响。',
      'profiles.empty': '还没有课程方案。可以新建，或直接使用默认通用规则。',
      'profiles.defaultTitle': '默认通用规则',
      'profiles.defaultDesc': '未命中任何课程方案时使用通用提示词，并保存到默认保存工作区下的「保存文件夹／课程名」。',
      'profiles.enabled': '启用此方案',
      'profiles.disabledTag': '已停用',
      'profiles.builtin': '预置方案',
      'profiles.autoTag': '自动混合',
      'profiles.allTag': '逐页读图',
      'profiles.textTag': '仅文字',
      'confirm.filteredAnim': '已在本机归并 {n} 个动画旧状态',
      'confirm.filteredLow': '并把 {m} 张疑似实拍、播放画面或低信息截图默认设为不保留',
      'confirm.lowBadge': '疑似无实质内容',
      'confirm.lowHint': '亮度与版面特征显示这可能是一段实拍或播放中的视频，并非清晰 PPT。默认不勾选；如确认有复习价值可手动保留。',
      'confirm.hybridHelp': '确认后才开始本地 OCR：文字较完整的页面把原始 OCR 输出直接交给文字整理模型，在最终汇总时统一纠错、去重与提炼，不设单独的 OCR 去重调用；文字过少、公式符号较多或 OCR 置信度偏低的页面，才由图表公式复核模型回看原图。',
      'confirm.rulesToggle': '生成规则',
      'confirm.matchedProfile': '已匹配课程方案',
      'confirm.noProfile': '未匹配专属方案 · 将使用默认提示词',
      'confirm.target': '预计保存到',
      'confirm.manageProfiles': '管理课程方案',
      'confirm.modelUnavailable': '以下模型槽位当前不可用，暂时不能生成。请在面板顶部选择可用模型，或先在 DSH 中完成模型配置。',
      'confirm.visionNotNeeded': '仅文字',
      'progress.routes': 'OCR 分流',
      'progress.ocrNote': '本地 OCR 正在识别文字，尚未调用模型。',
      'result.ocrText': '文字整理',
      'result.visualReviewed': '视觉复核',
      'result.units': '张',
      'result.profile': '课程方案',
      'result.profileNone': '默认通用规则',
      'result.textModel': '文字整理',
      'result.visionModel': '图表公式复核',
      'oneclick.course': '本次课程',
      'oneclick.select': '请选择课程方案',
      'oneclick.ready': '一键生成已就绪',
      'oneclick.notCalibrated': '尚未校准教室标志物',
      'oneclick.disabled': '未开启一键生成',
      'oneclick.readyHint': '选好视频后点「一键生成提纲」，将自动排除该课程教室实拍画面并直接生成，无需确认每一张截图。',
      'oneclick.noMarkerHint': '该课程还没有可用的教室标志物模板。可到「课程方案」校准，或先用「先提取并确认」。其他课程的模板绝不会用于本课程。',
      'oneclick.disabledHint': '该课程方案尚未开启一键生成，可在「课程方案」编辑开启；目前仍使用先提取并确认。',
      'oneclick.button': '一键生成提纲',
      'oneclick.starting': '正在启动一键任务…',
      'oneclick.manual': '先提取并确认（手动）',
      'oneclick.filterNote': '本机按当前课程专属标志物过滤教室全景，不消耗模型额度。',
      'result.autoMode': '一键生成',
      'result.markerFiltered': '已过滤教室实拍 {n} 张',
      'profiles.autoLabel': '启用一键生成（跳过逐张确认）',
      'profiles.autoHint': '仅在该课程已校准专属标志物后生效。开启后，一键任务自动排除命中标志物的教室画面，剩余候选直接进入 OCR／模型。',
      'profiles.markersTitle': '教室专属标志物',
      'profiles.markersNone': '尚未校准。请保存方案后，用一张该课程固定机位的清晰课堂实拍截图做一次校准。',
      'profiles.markersReady': '已校准 {n} 个标志物：{names}。只用于本课程，不会用于其他课程。',
      'profiles.markersPath': '课堂实拍参考截图路径（JPG/PNG）',
      'profiles.markersPlaceholder': '粘贴本机图片完整路径，例如 D:\\参考\\军事理论教室.jpg',
      'profiles.calibrate': '校准标志物',
      'profiles.calibrating': '正在校准…',
      'profiles.calibrated': '标志物校准完成，并已开启一键生成。请用下一节课的一键任务验证过滤效果。',
      'profiles.clearMarkers': '清除标志物',
      'profiles.markersCleared': '已清除该课程的标志物，并关闭一键生成。',
      'profiles.markersCalibrateHint': '当前校准预设针对固定正面机位的电子时钟、投影仪、讲台；不同教室请使用自己的参考截图重新校准，其他课程互不共用。',
      'profiles.autoTagOn': '一键就绪',
      'profiles.autoTagMarked': '有标志物',
    }

    const EN = {
      'app.title': 'Replay outline',
      'app.subtitle': 'Turn the slides in a lecture replay into a traceable exam revision note in Markdown.',
      'app.badge': 'Slides only',
      'app.loading': 'Connecting to the local notes service…',
      'app.loadFailed': 'Could not read the plugin state',
      'app.retry': 'Retry',
      'app.model': 'Current model',
      'app.modelPending': 'Reading model information',
      'app.modelUnavailable': 'No model available yet',
      'settings.label': 'Save inside workspace',
      'settings.save': 'Save location',
      'settings.saving': 'Saving…',
      'settings.saved': 'The Markdown save location was updated.',
      'settings.hint': 'Enter a folder relative to the workspace',
      'import.title': 'Choose one lecture MP4',
      'import.desc': 'Pick a local video, review the detected PPT frames yourself, and only then ask the model for a revision outline.',
      'import.choose': 'Choose video folder',
      'import.rescan': 'Choose another folder',
      'import.choosing': 'Reading folder…',
      'import.scanning': 'Looking for MP4 files…',
      'import.dirLabel': 'Selected folder',
      'import.count': 'MP4 files',
      'import.emptyTitle': 'No MP4 in this folder',
      'import.emptyDesc': 'Choose the folder that contains the downloaded lecture video. You can also move the video into a dedicated folder first.',
      'import.pickOne': 'Choose the lecture to outline',
      'import.start': 'Extract slide frames',
      'import.starting': 'Creating task…',
      'import.privacy': 'The video is read locally without its audio. No model is called before you confirm the frames.',
      'import.catTip': 'Using an extension such as Cat-Catch? Choose the folder containing the single MP4 download.',
      'import.defaultFolderHint': 'The Downloads folder is scanned automatically. Change it in DSH Settings → Replay outline.',
      'import.noPicker': 'This window has no folder picker. Please open DSH Desktop when using this panel.',
      'import.orPath': 'Or use a folder path',
      'import.pathPlaceholder': 'Paste the full path of the folder containing the MP4',
      'import.readPath': 'Read',
      'history.title': 'Recent tasks',
      'history.open': 'Open',
      'history.slides': 'slides in review',
      'history.created': 'Created',
      'job.back': 'Import another video',
      'job.duration': 'Duration',
      'job.size': 'File size',
      'job.videoInfo': 'Local MP4',
      'confirm.title': 'Review the extracted PPT frames',
      'confirm.found': 'Found',
      'confirm.distinct': 'usable frames. Review them before generating the outline.',
      'confirm.help': 'Motion from the classroom inset in the top-right corner is ignored, and brief transition samples are filtered out. Progressive slide builds can produce similar frames: uncheck intermediate states you do not need.',
      'confirm.selectAll': 'Select all',
      'confirm.clearAll': 'Clear selection',
      'confirm.keep': 'Kept',
      'confirm.of': 'of',
      'confirm.slide': '',
      'confirm.course': 'Course name',
      'confirm.coursePlaceholder': 'e.g. Military Theory',
      'confirm.lecture': 'Lecture or topic',
      'confirm.lecturePlaceholder': 'e.g. Lecture 7–8: Mao Zedong’s military thought',
      'confirm.naming': 'Used in the note title and Markdown filename. Leave blank for the default.',
      'confirm.output': 'Will be saved in the workspace at',
      'confirm.generate': 'Confirm and generate outline',
      'confirm.generating': 'Submitting…',
      'confirm.none': 'Keep at least one PPT frame to continue.',
      'confirm.zeroSlides': 'No usable PPT frames were found, so the outline cannot be generated. Retry extraction or import another video.',
      'confirm.modelUnavailable': 'No DSH model is available right now. Configure a model in DSH, then come back and try again.',
      'confirm.draftSaved': 'Selections and titles are saved as a draft automatically',
      'confirm.draftError': 'Draft not saved yet: ',
      'progress.extractingTitle': 'Extracting PPT frames',
      'progress.generatingTitle': 'Generating the revision outline',
      'progress.localNote': 'Frame extraction runs entirely on this computer. No model has been called yet.',
      'progress.modelNote': 'Using the model and quota currently configured in DSH.',
      'progress.cancel': 'Cancel task',
      'progress.cancelling': 'Cancelling…',
      'progress.wait': 'Keep DSH open. You may switch to another conversation; the task continues in the background.',
      'error.extractTitle': 'Frame extraction did not finish',
      'error.generateTitle': 'The outline was not generated',
      'error.retryExtract': 'Retry frame extraction',
      'error.retryGenerate': 'Return to frames and retry',
      'error.keepCaches': 'Frames that were already analysed stay cached, so a retry does not send them to the model again.',
      'error.hintExtract': 'Extraction has stopped. Review the reason below, then retry or import another video.',
      'error.hintGenerate': 'Generation has stopped and is not continuing in the background. Retry with the button below once the cause is resolved.',
      'error.back': 'Back to import',
      'result.successTitle': 'Revision outline generated',
      'result.successDesc': 'Saved as a Markdown file inside the workspace.',
      'result.location': 'Saved at',
      'result.copyMd': 'Copy Markdown',
      'result.copiedMd': 'Markdown copied',
      'result.copyPath': 'Copy full path',
      'result.copiedPath': 'Path copied',
      'result.preview': 'Markdown preview',
      'result.slides': 'confirmed frames',
      'result.characters': 'characters',
      'result.model': 'Generated with',
      'result.adjust': 'Adjust frames or title and regenerate',
      'result.newOne': 'Outline another lecture',
      'result.copyFailed': 'Could not copy. Select the text and copy it manually.',
      'result.noNote': 'The Markdown content could not be found in the task directory. It may have been removed externally; you can regenerate it.',
      'delete.action': 'Delete task',
      'delete.confirm': 'Delete this task and its cached screenshots? The Markdown already saved in the workspace will be kept.',
      'delete.done': 'Task records and cached frames deleted. Saved Markdown files were kept.',
      'job.notFound': 'This task could not be found.',
      'status.extracting': 'Extracting frames',
      'status.awaiting_confirmation': 'Needs your review',
      'status.generating': 'Generating',
      'status.done': 'Completed',
      'status.failed': 'Not completed',
      'common.processing': 'Working…',
      'job.loading': 'Loading task…',
      'app.badgeV2': 'OCR routing · two models',
      'settings.outputWorkspace': 'Default save workspace',
      'settings.folder': 'Save folder',
      'settings.runtimeWorkspace': 'Runtime data workspace',
      'settings.runtimeHint': 'Jobs, screenshots, OCR and model caches live in .course-replay-notes of this workspace. Switching shows the history of that workspace.',
      'settings.profiles': 'Course profiles',
      'settings.profilesCount': 'saved',
      'settings.modelsTitle': 'Model slots',
      'settings.modelsHint': 'Models come from DSH. These choices affect this plugin only, not DSH’s global default.',
      'settings.modelsPanel': 'Models & profiles',
      'common.expand': 'Expand',
      'common.collapse': 'Collapse',
      'import.selectedLabel': 'Selected',
      'import.noneSelected': 'No video selected yet',
      'settings.navLabel': 'Replay outline',
      'settings.movedHint': 'Workspace binding, save folder and the default MP4 folder have moved to DSH Settings → Replay outline.',
      'settings.pageIntro': 'Manage workspace binding, note destination and the default video source for Replay outline. Model slots and course profiles remain in the Replay outline panel.',
      'settings.workspaceTitle': 'Workspace binding',
      'settings.outputHint': 'Unmatched courses save to this workspace under Save folder / course name. Each course profile may bind its own destination.',
      'settings.runtimeRowHint': 'Jobs, frames, OCR and model caches live in .course-replay-notes of this workspace. Switching shows that workspace’s task history; stop running tasks first.',
      'settings.videoTitle': 'Default MP4 folder',
      'settings.videoLabel': 'Full folder path',
      'settings.videoHint': 'Replay outline scans this folder for MP4 files automatically when opened. Only .mp4 files directly inside this folder are read.',
      'settings.saveVideo': 'Save video folder',
      'settings.resetDownloads': 'Restore Downloads folder',
      'settings.videoSaved': 'Default MP4 folder saved. The Replay outline panel will scan it automatically.',
      'settings.workspaceSaved': 'Workspace binding and default save directory saved.',
      'settings.loading': 'Loading Replay outline settings…',
      'settings.suggestedTag': 'System Downloads folder',
      'settings.configSaved': 'Settings saved.',
      'settings.workspaceUnavailable': 'Workspace unavailable',
      'model.text': 'Text model',
      'model.vision': 'Charts & formulas model',
      'model.textHint': 'Receives raw OCR directly; cleans, deduplicates and writes the outline',
      'model.visionHint': 'Reviews flagged images, charts, formulas and low-confidence frames only',
      'model.follow': 'Follow current DSH model',
      'model.reasoning': 'Reasoning effort',
      'model.noImage': 'No image input',
      'model.unavailable': 'Currently unavailable',
      'profiles.title': 'Course profiles',
      'profiles.subtitle': 'Each course can bind its own instructions, workspace, folder and visual policy. Unmatched courses use the default rules.',
      'profiles.new': 'New course profile',
      'profiles.edit': 'Edit',
      'profiles.delete': 'Delete',
      'profiles.save': 'Save profile',
      'profiles.saving': 'Saving profile…',
      'profiles.cancel': 'Cancel',
      'profiles.name': 'Course name',
      'profiles.namePlaceholder': 'e.g. Modern Chinese History',
      'profiles.aliases': 'Aliases (optional)',
      'profiles.aliasesPlaceholder': 'Comma-separated, e.g. another course name shown by the platform',
      'profiles.aliasesHint': 'Matching ignores case, spaces and common separators.',
      'profiles.workspace': 'Save to workspace',
      'profiles.folder': 'Course folder',
      'profiles.policy': 'Visual review policy',
      'profiles.policyAuto': 'Automatic hybrid (recommended)',
      'profiles.policyAll': 'Visually review every retained slide',
      'profiles.policyText': 'Text only (never call the vision model)',
      'profiles.instructions': 'Course-specific instructions',
      'profiles.instructionsPlaceholder': 'Describe what this course should emphasise, retain or avoid.',
      'profiles.instructionsHint': 'Adjusts emphasis only and never overrides factual grounding. Unmatched courses use the default prompt.',
      'profiles.saved': 'Course profile saved.',
      'profiles.deleted': 'Course profile deleted.',
      'profiles.confirmDelete': 'Delete this course profile? Existing notes and tasks are not affected.',
      'profiles.empty': 'No course profiles yet. Create one or use the default rules.',
      'profiles.defaultTitle': 'Default general rules',
      'profiles.defaultDesc': 'Unmatched courses use the general prompt and save under the default workspace’s output folder and course-name subfolder.',
      'profiles.enabled': 'Profile enabled',
      'profiles.disabledTag': 'Disabled',
      'profiles.builtin': 'Built in',
      'profiles.autoTag': 'Automatic hybrid',
      'profiles.allTag': 'Review every slide',
      'profiles.textTag': 'Text only',
      'confirm.filteredAnim': 'Merged {n} obsolete animation states locally',
      'confirm.filteredLow': 'and left {m} camera/video-like low-information captures unchecked',
      'confirm.lowBadge': 'Likely non-slide',
      'confirm.lowHint': 'Tone and layout suggest a camera view or playing video rather than a clear slide. It is unchecked by default; keep it manually if it is useful.',
      'confirm.hybridHelp': 'Local OCR runs only after confirmation. Raw OCR from readable text slides goes directly to the text model, which cleans, deduplicates and outlines in one final pass; sparse, formula-heavy or low-confidence slides go to the vision model first.',
      'confirm.rulesToggle': 'Generation rules',
      'confirm.matchedProfile': 'Matched course profile',
      'confirm.noProfile': 'No profile matched · default prompt will be used',
      'confirm.target': 'Planned destination',
      'confirm.manageProfiles': 'Manage profiles',
      'confirm.modelUnavailable': 'One or more required model slots are unavailable. Choose available models at the top of the panel or configure DSH first.',
      'confirm.visionNotNeeded': 'Text only',
      'progress.routes': 'OCR routing',
      'progress.ocrNote': 'Local OCR is reading the slides. No model has been called yet.',
      'result.ocrText': 'Text route',
      'result.visualReviewed': 'Visual review',
      'result.units': 'slides',
      'result.profile': 'Course profile',
      'result.profileNone': 'Default general rules',
      'result.textModel': 'Text',
      'result.visionModel': 'Visual',
      'oneclick.course': 'Course for this run',
      'oneclick.select': 'Choose a course profile',
      'oneclick.ready': 'One-click ready',
      'oneclick.notCalibrated': 'Markers not calibrated',
      'oneclick.disabled': 'One-click disabled',
      'oneclick.readyHint': 'After choosing the video, click “One-click outline”. Classroom views matching this course’s landmarks are excluded locally and the outline is generated without slide-by-slide confirmation.',
      'oneclick.noMarkerHint': 'This course has no classroom landmark template yet. Calibrate it under Course profiles, or use the manual confirmation path. Templates from other courses are never applied here.',
      'oneclick.disabledHint': 'One-click generation is disabled for this profile. Enable it in Course profiles, or use the manual confirmation path.',
      'oneclick.button': 'One-click outline',
      'oneclick.starting': 'Starting one-click task…',
      'oneclick.manual': 'Extract and review manually',
      'oneclick.filterNote': 'Classroom views are filtered locally with this course’s own landmarks. No model quota is used.',
      'result.autoMode': 'One-click',
      'result.markerFiltered': 'Classroom views filtered: {n}',
      'profiles.autoLabel': 'Enable one-click generation (skip frame confirmation)',
      'profiles.autoHint': 'Takes effect only after this course has its own calibrated landmarks. One-click tasks remove matching classroom views locally, then process the remaining slides.',
      'profiles.markersTitle': 'Course-specific classroom landmarks',
      'profiles.markersNone': 'Not calibrated yet. After saving the profile, use one clear classroom-view screenshot from this course’s fixed camera to calibrate once.',
      'profiles.markersReady': '{n} landmarks calibrated: {names}. Used only for this course.',
      'profiles.markersPath': 'Classroom reference screenshot path (JPG/PNG)',
      'profiles.markersPlaceholder': 'Paste the full local image path',
      'profiles.calibrate': 'Calibrate landmarks',
      'profiles.calibrating': 'Calibrating…',
      'profiles.calibrated': 'Landmarks calibrated and one-click generation enabled.',
      'profiles.clearMarkers': 'Clear landmarks',
      'profiles.markersCleared': 'Landmarks cleared and one-click generation disabled for this course.',
      'profiles.markersCalibrateHint': 'The preset locates the electronic clock, projector and podium for the fixed front camera. Use a reference screenshot from the same classroom; courses never share templates.',
      'profiles.autoTagOn': 'One-click ready',
      'profiles.autoTagMarked': 'Has landmarks',
    }

    const CSS = `
.crn-root,.crn-root *{box-sizing:border-box}
.crn-root{height:100%;overflow-y:auto;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:inherit;-webkit-font-smoothing:antialiased}
.crn-shell{width:min(1220px,100%);margin:0 auto;padding:28px 32px 72px}
.crn-header{display:flex;align-items:flex-start;justify-content:space-between;gap:24px;margin-bottom:20px}
.crn-brand{display:flex;align-items:center;gap:15px;min-width:0}
.crn-mark{width:44px;height:44px;flex:0 0 auto;display:grid;place-items:center;border-radius:13px;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,var(--dsw-alias-bg-base));border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 24%,var(--dsw-alias-border-l1))}
.crn-title{margin:0;font-size:24px;line-height:1.25;font-weight:680;letter-spacing:.01em}
.crn-subtitle{margin:6px 0 0;color:var(--dsw-alias-label-secondary);font-size:13.5px;line-height:1.55}
.crn-head-tags{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px;padding-top:5px}
.crn-pill{display:inline-flex;align-items:center;gap:6px;min-height:26px;padding:3px 10px;border-radius:999px;font-size:12px;line-height:1.35;white-space:nowrap;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);max-width:230px;overflow:hidden;text-overflow:ellipsis}
.crn-pill-accent{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 24%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,var(--dsw-alias-bg-base))}
.crn-pill-success{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 24%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 9%,var(--dsw-alias-bg-base))}
.crn-pill-warn{color:var(--dsw-alias-state-warn-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 24%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 9%,var(--dsw-alias-bg-base))}
.crn-pill-error{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 24%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 9%,var(--dsw-alias-bg-base))}
.crn-pill-idle{color:var(--dsw-alias-state-idle-primary)}
.crn-settings{display:flex;align-items:center;flex-wrap:wrap;gap:9px 12px;padding:11px 15px;margin-bottom:18px;border-radius:12px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1)}
.crn-settings-label{display:flex;align-items:center;gap:7px;color:var(--dsw-alias-label-secondary);font-size:12.5px;font-weight:550}
.crn-settings-form{display:flex;align-items:center;flex-wrap:wrap;gap:8px;flex:1;min-width:240px}
.crn-input{font:inherit;font-size:13px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:7px 10px;outline:none;transition:border-color .15s,box-shadow .15s;min-width:0}
.crn-input::placeholder{color:var(--dsw-alias-label-secondary);opacity:.72}
.crn-input:focus{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent)}
.crn-settings .crn-input{width:190px}
.crn-settings-path{font-size:12px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.crn-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:36px;padding:7px 15px;border-radius:9px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;font-weight:560;line-height:1.3;cursor:pointer;transition:background .15s,border-color .15s,transform .12s,filter .15s;white-space:nowrap}
.crn-btn:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-label-secondary)}
.crn-btn:active:not(:disabled){transform:translateY(1px)}
.crn-btn:focus-visible,.crn-back:focus-visible,.crn-file-row:focus-visible,.crn-history-row:focus-visible,.crn-check-card:focus-within{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.crn-btn:disabled{opacity:.48;cursor:not-allowed}
.crn-btn-primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);font-weight:620}
.crn-btn-primary:hover:not(:disabled){background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);filter:brightness(1.08)}
.crn-btn-ghost{border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary)}
.crn-btn-ghost:hover:not(:disabled){color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border-color:transparent}
.crn-btn-danger{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 30%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 6%,var(--dsw-alias-bg-base))}
.crn-btn-sm{min-height:30px;padding:4px 11px;font-size:12.5px;border-radius:8px}
.crn-btn-lg{min-height:44px;padding:10px 22px;font-size:14px;border-radius:11px}
.crn-banner{display:flex;align-items:flex-start;gap:9px;padding:11px 14px;border-radius:11px;margin-bottom:16px;font-size:13px;line-height:1.6;overflow-wrap:anywhere}
.crn-banner svg{flex:0 0 auto;margin-top:2px}
.crn-banner-error{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,var(--dsw-alias-bg-base));border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 23%,var(--dsw-alias-border-l1))}
.crn-banner-success{color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 8%,var(--dsw-alias-bg-base));border:1px solid color-mix(in srgb,var(--dsw-alias-state-success-primary) 23%,var(--dsw-alias-border-l1))}
.crn-banner-warn{color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 8%,var(--dsw-alias-bg-base));border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 23%,var(--dsw-alias-border-l1))}
.crn-card{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:16px;overflow:hidden}
.crn-import{padding:24px 26px 22px;position:relative}
.crn-import-head{display:flex;align-items:flex-start;gap:18px}
.crn-import-icon{flex:0 0 auto;width:44px;height:44px;display:grid;place-items:center;border-radius:13px;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,var(--dsw-alias-bg-base));border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 18%,var(--dsw-alias-border-l1))}
.crn-h2{margin:0;font-size:20px;line-height:1.4;font-weight:650;letter-spacing:.005em}
.crn-muted{margin:6px 0 0;font-size:13px;line-height:1.7;color:var(--dsw-alias-label-secondary)}
.crn-import-actions{display:flex;flex-wrap:wrap;align-items:center;gap:10px 12px;margin-top:18px}
.crn-path-form{display:flex;align-items:center;gap:8px;flex:1 1 320px;min-width:0}
.crn-path-form .crn-input{flex:1;min-height:34px;font-size:12.5px;padding:6px 10px}
.crn-path-or{flex:0 0 auto;color:var(--dsw-alias-label-secondary);font-size:12px;white-space:nowrap}
.crn-import-tip{margin-top:19px;padding-top:17px;border-top:1px solid var(--dsw-alias-border-l1);display:flex;flex-direction:column;gap:6px;color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.65}
.crn-tip-line{display:flex;align-items:flex-start;gap:7px}
.crn-tip-line svg{flex:0 0 auto;margin-top:2px}
.crn-scan{margin-top:22px;border:1px solid var(--dsw-alias-border-l1);border-radius:13px;background:var(--dsw-alias-bg-base);overflow:hidden}
.crn-scan-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px 15px;background:var(--dsw-alias-bg-layer-2);border-bottom:1px solid var(--dsw-alias-border-l1)}
.crn-scan-dir{font-size:12px;color:var(--dsw-alias-label-secondary);min-width:0;overflow-wrap:anywhere;line-height:1.5}
.crn-scan-dir strong{color:var(--dsw-alias-label-primary);font-weight:560;margin-right:7px}
.crn-scan-count{flex:0 0 auto;font-size:12px;color:var(--dsw-alias-brand-primary);font-weight:600}
.crn-file-list{max-height:292px;overflow-y:auto;padding:6px}
.crn-file-row{display:flex;align-items:center;gap:10px;width:100%;padding:8px 10px;border-radius:9px;border:1px solid transparent;background:transparent;color:inherit;text-align:left;font:inherit;cursor:pointer}
.crn-file-row:hover{background:var(--dsw-alias-bg-layer-2)}
.crn-file-row[aria-pressed="true"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,var(--dsw-alias-bg-base));border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 32%,var(--dsw-alias-border-l1))}
.crn-file-icon{width:30px;height:30px;flex:0 0 auto;border-radius:8px;display:grid;place-items:center;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary)}
.crn-file-row[aria-pressed="true"] .crn-file-icon{color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,var(--dsw-alias-bg-base))}
.crn-file-copy{min-width:0;flex:1}
.crn-file-name{display:block;font-size:13.5px;font-weight:560;line-height:1.45;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.crn-file-meta{display:block;margin-top:2px;font-size:11.5px;color:var(--dsw-alias-label-secondary);line-height:1.45}
.crn-radio{width:18px;height:18px;flex:0 0 auto;border-radius:50%;border:1.5px solid var(--dsw-alias-border-l2);display:grid;place-items:center;color:var(--dsw-alias-bg-base)}
.crn-file-row[aria-pressed="true"] .crn-radio{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}
.crn-empty{padding:28px 20px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.7}
.crn-empty strong{display:block;color:var(--dsw-alias-label-primary);font-weight:600;font-size:14px;margin-bottom:3px}
.crn-scan-foot{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:13px 15px;border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1)}
.crn-scan-foot .crn-muted{margin:0;font-size:12px;line-height:1.55}
.crn-scan-picked{margin:0;min-width:0;font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.crn-scan-picked strong{margin-right:7px;color:var(--dsw-alias-label-primary);font-weight:560}
.crn-scan-actions{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px;margin-left:auto}
.crn-history{padding:14px 15px 13px}
.crn-section-head{display:flex;align-items:center;gap:8px;margin:0 0 10px 2px;font-size:13px;font-weight:620;color:var(--dsw-alias-label-secondary)}
.crn-history-list{display:flex;flex-direction:column;gap:6px;max-height:380px;overflow-y:auto;margin:0 -4px;padding:0 4px}
.crn-history-row{display:flex;align-items:center;gap:10px;width:100%;text-align:left;font:inherit;color:inherit;background:transparent;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:9px 11px;cursor:pointer;transition:background .15s,border-color .15s}
.crn-history-row:hover{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-border-l2)}
.crn-history-row:focus-visible{outline-offset:-3px}
.crn-history-copy{flex:1;min-width:0}
.crn-history-name{display:block;font-size:13px;font-weight:560;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.crn-history-meta{display:block;margin-top:3px;font-size:11.5px;color:var(--dsw-alias-label-secondary);line-height:1.45;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.crn-job-head{margin-bottom:18px}
.crn-back{display:inline-flex;align-items:center;gap:6px;border:0;background:transparent;padding:4px 6px 4px 0;margin-bottom:12px;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12.5px;font-weight:540;cursor:pointer;border-radius:6px}
.crn-back:hover{color:var(--dsw-alias-label-primary)}
.crn-job-title-row{display:flex;align-items:center;gap:13px;min-width:0}
.crn-job-icon{width:42px;height:42px;flex:0 0 auto;border-radius:12px;display:grid;place-items:center;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,var(--dsw-alias-bg-base));border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 19%,var(--dsw-alias-border-l1))}
.crn-job-name-wrap{min-width:0;flex:1}
.crn-job-name{margin:0;font-size:18px;line-height:1.4;font-weight:640;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.crn-job-meta{display:flex;flex-wrap:wrap;align-items:center;gap:5px 12px;margin-top:4px;font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.55}
.crn-meta-item{display:inline-flex;align-items:center;gap:5px}
.crn-job-state{flex:0 0 auto}
.crn-progress{padding:31px 31px 27px}
.crn-progress-head{display:flex;gap:17px;align-items:flex-start}
.crn-spinner{flex:0 0 auto;width:39px;height:39px;border-radius:50%;border:3px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 20%,var(--dsw-alias-bg-base));border-top-color:var(--dsw-alias-brand-primary);animation:crn-spin .85s linear infinite}
.crn-spinner-sm{width:16px;height:16px;border-width:2px}
.crn-progress-copy{flex:1;min-width:0}
.crn-progress-label{margin:2px 0 0;font-size:12.5px;font-weight:600;color:var(--dsw-alias-brand-primary);letter-spacing:.02em}
.crn-progress-title{margin:6px 0 0;font-size:18px;font-weight:630;line-height:1.5;overflow-wrap:anywhere}
.crn-progress-detail{margin:5px 0 0;color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.65}
.crn-progress-track-wrap{margin-top:25px}
.crn-progress-track{height:8px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);overflow:hidden;position:relative}
.crn-progress-fill{height:100%;border-radius:inherit;background:var(--dsw-alias-brand-primary);transition:width .3s ease}
.crn-progress-fill.crn-indeterminate{position:absolute;width:38%;animation:crn-indeterminate 1.5s ease-in-out infinite}
.crn-progress-numbers{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:9px;font-size:12px;color:var(--dsw-alias-label-secondary)}
.crn-progress-numbers strong{font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);font-weight:610}
.crn-progress-foot{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-top:24px;padding-top:17px;border-top:1px solid var(--dsw-alias-border-l1)}
.crn-progress-notes{display:flex;flex-direction:column;gap:3px;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary);min-width:0}
.crn-progress-notes span{display:flex;align-items:flex-start;gap:6px}
.crn-progress-notes svg{flex:0 0 auto;margin-top:2px}
.crn-card.crn-confirm{padding:27px 28px 24px;overflow:visible}
.crn-confirm-top{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;margin-bottom:9px}
.crn-confirm-count{color:var(--dsw-alias-brand-primary);font-weight:650}
.crn-confirm-help{max-width:850px}
.crn-confirm-rules{margin-top:2px}
.crn-confirm-rules-summary{display:inline-flex;align-items:center;gap:6px;padding:4px 6px;border-radius:6px;cursor:pointer;font-size:12.5px;font-weight:580;color:var(--dsw-alias-brand-primary)}
.crn-confirm-rules-summary:hover{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,transparent)}
.crn-confirm-rules-summary:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.crn-confirm-rules[open] .crn-confirm-rules-summary{margin-bottom:4px}
.crn-confirm-rules .crn-confirm-help{margin:0}
.crn-confirm-instructions{flex-basis:100%;display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-width:0;padding-left:23px}
.crn-confirm-instructions-text{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}
.crn-confirm-instructions-text.is-open{display:block;-webkit-line-clamp:unset}
.crn-confirm-match .crn-confirm-instructions .crn-link-btn{margin-left:0;padding:0 4px}
.crn-link-btn{border:0;background:transparent;color:var(--dsw-alias-brand-primary);font:inherit;font-size:12.5px;font-weight:580;cursor:pointer;padding:4px 6px;border-radius:6px;white-space:nowrap}
.crn-link-btn:hover{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,transparent)}
.crn-link-btn:disabled{opacity:.45;cursor:not-allowed}
.crn-link-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.crn-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(195px,1fr));gap:13px;margin-top:21px}
.crn-check-card{display:flex;flex-direction:column;min-width:0;border:1px solid var(--dsw-alias-border-l1);border-radius:11px;overflow:hidden;background:var(--dsw-alias-bg-base);cursor:pointer;transition:border-color .15s,opacity .15s,box-shadow .15s;position:relative}
.crn-check-card:hover{border-color:var(--dsw-alias-border-l2)}
.crn-check-card[data-checked="true"]{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 38%,var(--dsw-alias-border-l1));box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,transparent)}
.crn-check-card[data-checked="false"]{opacity:.5}
.crn-check-card[data-checked="false"]:hover{opacity:.76}
.crn-thumb{display:block;width:100%;aspect-ratio:16/9;object-fit:contain;background:var(--dsw-alias-bg-layer-2);pointer-events:none;user-select:none}
.crn-check-input{position:absolute;top:8px;left:8px;width:18px;height:18px;margin:0;accent-color:var(--dsw-alias-brand-primary);cursor:pointer;z-index:1}
.crn-thumb-meta{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);font-size:12px;line-height:1.45}
.crn-slide-no{font-weight:620;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary)}
.crn-slide-time{display:inline-flex;align-items:center;gap:4px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.crn-form-row{display:grid;grid-template-columns:1fr 1.35fr;gap:14px;margin-top:24px;padding-top:22px;border-top:1px solid var(--dsw-alias-border-l1)}
.crn-field{display:flex;flex-direction:column;gap:7px;min-width:0}
.crn-field label{font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary)}
.crn-field .crn-input{width:100%;min-height:38px;padding:8px 11px;font-size:13px}
.crn-form-note{margin-top:9px;font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.65;overflow-wrap:anywhere}
.crn-confirm-bar{position:sticky;top:8px;z-index:6;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px 18px;margin-top:18px;padding:10px 12px 10px 15px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1);box-shadow:0 6px 20px color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent)}
.crn-confirm-save{flex:1 1 300px;font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.65;min-width:0;overflow-wrap:anywhere}
.crn-confirm-save-line{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 6px}
.crn-confirm-save code{font:inherit;color:var(--dsw-alias-label-primary);font-weight:560;min-width:0}
.crn-confirm-actions{display:flex;align-items:center;gap:8px;flex:0 0 auto;flex-wrap:nowrap}
.crn-error-card{padding:31px}
.crn-error-head{display:flex;gap:15px;align-items:flex-start}
.crn-error-icon{width:42px;height:42px;flex:0 0 auto;display:grid;place-items:center;border-radius:12px;color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,var(--dsw-alias-bg-base))}
.crn-error-message{margin-top:15px;padding:12px 14px;border-radius:10px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 20%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 6%,var(--dsw-alias-bg-base));font-size:13px;line-height:1.75;overflow-wrap:anywhere;white-space:pre-wrap}
.crn-error-actions{display:flex;align-items:center;flex-wrap:wrap;gap:9px;margin-top:19px}
.crn-result-head{padding:27px 29px 24px;display:flex;gap:16px;align-items:flex-start}
.crn-success-icon{width:46px;height:46px;flex:0 0 auto;border-radius:13px;display:grid;place-items:center;color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 11%,var(--dsw-alias-bg-base));border:1px solid color-mix(in srgb,var(--dsw-alias-state-success-primary) 24%,var(--dsw-alias-border-l1))}
.crn-result-main{flex:1;min-width:0}
.crn-result-stats{display:flex;flex-wrap:wrap;gap:7px;margin-top:12px}
.crn-result-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:15px}
.crn-path-box{margin:0 29px 24px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px 13px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base)}
.crn-path-label{flex:0 0 auto;font-size:11.5px;font-weight:600;color:var(--dsw-alias-label-secondary);letter-spacing:.02em}
.crn-path-value{flex:1;min-width:0;font-size:12.5px;line-height:1.6;overflow-wrap:anywhere;color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace}
.crn-preview-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 19px;border-top:1px solid var(--dsw-alias-border-l1);border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2)}
.crn-preview-title{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:620;color:var(--dsw-alias-label-primary)}
.crn-markdown{margin:0;padding:24px 28px 30px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Consolas,"Liberation Mono","Microsoft YaHei",monospace;font-size:13px;line-height:1.95;white-space:pre-wrap;overflow-wrap:anywhere;tab-size:2}
.crn-result-foot{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:16px 28px;border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1)}
.crn-result-foot-note{font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.6}
.crn-loading{display:flex;align-items:center;justify-content:center;gap:10px;padding:52px 24px;color:var(--dsw-alias-label-secondary);font-size:13px}
.crn-center-card{padding:34px;text-align:center}
.crn-center-card .crn-btn{margin-top:17px}
.crn-control-label{display:inline-flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:600;white-space:nowrap}
.crn-select{font:inherit;font-size:12.5px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:6px 26px 6px 9px;min-height:33px;max-width:100%;outline:none;cursor:pointer}
.crn-select:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.crn-select:disabled{opacity:.55;cursor:not-allowed}
.crn-select-workspace{max-width:260px}
.crn-select-model{max-width:280px;min-width:185px}
.crn-select-effort{max-width:160px}
.crn-model-slot{display:flex;flex-direction:column;gap:5px;min-width:0;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base)}
.crn-model-slot-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.crn-model-slot-title{display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:620;color:var(--dsw-alias-label-primary)}
.crn-model-slot-hint{font-size:11.5px;color:var(--dsw-alias-label-secondary);line-height:1.55}
.crn-model-controls{display:flex;align-items:center;flex-wrap:wrap;gap:7px;margin-top:2px}
.crn-dot{width:7px;height:7px;border-radius:50%;flex:0 0 auto;background:var(--dsw-alias-state-idle-primary)}
.crn-dot-ok{background:var(--dsw-alias-state-success-primary)}
.crn-dot-error{background:var(--dsw-alias-state-error-primary)}
.crn-model-slot .crn-select-model{flex:1 1 200px;max-width:100%}
.crn-profiles-panel{padding:22px 24px;margin-bottom:18px}
.crn-profiles-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:15px}
.crn-profiles-list{display:flex;flex-direction:column;gap:8px}
.crn-profile-row{display:flex;align-items:center;gap:12px;padding:11px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base)}
.crn-profile-main{flex:1;min-width:0}
.crn-profile-name{font-size:13.5px;font-weight:620;color:var(--dsw-alias-label-primary);display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.crn-profile-meta{font-size:11.5px;color:var(--dsw-alias-label-secondary);line-height:1.6;margin-top:3px;overflow-wrap:anywhere}
.crn-profile-excerpt{font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.65;margin-top:5px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:3.3em;overflow:hidden}
.crn-profile-actions{display:flex;gap:6px;flex:0 0 auto;flex-wrap:wrap;justify-content:flex-end}
.crn-profile-form{display:flex;flex-direction:column;gap:14px;padding-top:3px}
.crn-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px 14px}
.crn-field-inline{display:flex;flex-direction:column;gap:6px;min-width:0}
.crn-field-inline>label,.crn-field-inline>.crn-field-title{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary)}
.crn-field-inline .crn-input,.crn-field-inline .crn-select{width:100%;min-height:36px;font-size:13px}
.crn-textarea{width:100%;min-height:112px;resize:vertical;font:inherit;font-size:13px;line-height:1.75;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:9px;padding:9px 11px;outline:none}
.crn-textarea:focus{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent)}
.crn-textarea::placeholder{color:var(--dsw-alias-label-secondary);opacity:.72}
.crn-check-inline{display:inline-flex;align-items:center;gap:7px;font-size:12.5px;color:var(--dsw-alias-label-primary);cursor:pointer}
.crn-check-inline input{width:16px;height:16px;accent-color:var(--dsw-alias-brand-primary)}
.crn-profile-form-foot{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding-top:2px}
.crn-confirm-match{margin-top:12px;display:flex;align-items:flex-start;gap:8px;flex-wrap:wrap;padding:9px 11px;border-radius:9px;background:var(--dsw-alias-bg-layer-2);font-size:12px;line-height:1.65;color:var(--dsw-alias-label-secondary)}
.crn-confirm-match strong{color:var(--dsw-alias-label-primary);font-weight:610}
.crn-confirm-match code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11.5px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.crn-confirm-match .crn-link-btn{margin-left:auto;padding:0 4px}
.crn-low-badge{position:absolute;top:8px;right:8px;z-index:1;max-width:calc(100% - 40px);padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:600;line-height:1.5;color:var(--dsw-alias-state-warn-primary);background:var(--dsw-alias-bg-overlay);border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 35%,var(--dsw-alias-border-l1));box-shadow:0 1px 4px color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent)}
.crn-check-card[data-low="true"] .crn-thumb{filter:saturate(.75)}
.crn-detect-note{margin-top:8px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.7}
.crn-detect-note strong{color:var(--dsw-alias-state-warn-primary);font-weight:600}
.crn-onclick-setup{margin-top:20px;padding:13px 15px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-base);display:flex;flex-direction:column;gap:8px}
.crn-onclick-row{display:flex;align-items:center;flex-wrap:wrap;gap:9px}
.crn-onclick-row .crn-select{min-width:220px;font-weight:600}
.crn-onclick-hint{font-size:12px;line-height:1.7;color:var(--dsw-alias-label-secondary)}
.crn-marker-box{margin-top:14px;padding:13px 14px;border-radius:11px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);display:flex;flex-direction:column;gap:9px}
.crn-marker-box-title{font-size:12.5px;font-weight:620;color:var(--dsw-alias-label-primary);display:flex;align-items:center;gap:6px}
.crn-marker-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.crn-marker-row .crn-input{flex:1;min-width:230px}
.crn-settings-page{color:var(--dsw-alias-label-primary);font-family:inherit;font-size:13px;line-height:1.6;padding:2px 0 24px;max-width:820px}
.crn-settings-page *{box-sizing:border-box}
.crn-settings-page-title{margin:0 0 6px;font-size:20px;line-height:1.4;font-weight:680;color:var(--dsw-alias-label-primary)}
.crn-settings-page-intro{margin:0 0 18px;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.75}
.crn-settings-section{margin-top:14px;padding:18px 19px 17px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1)}
.crn-settings-section-head{display:flex;align-items:center;gap:8px;margin-bottom:13px;font-size:14px;font-weight:650;color:var(--dsw-alias-label-primary)}
.crn-settings-field{display:flex;flex-direction:column;gap:6px;margin-top:13px}
.crn-settings-field:first-of-type{margin-top:0}
.crn-settings-field>label,.crn-settings-field>.crn-field-title{font-size:12.5px;font-weight:610;color:var(--dsw-alias-label-primary)}
.crn-settings-field .crn-input,.crn-settings-field .crn-select{width:100%;min-height:37px;font-size:13px}
.crn-settings-field-row{display:grid;grid-template-columns:1.1fr .9fr;gap:13px;align-items:end}
.crn-settings-inline{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.crn-settings-inline .crn-input{flex:1;min-width:230px}
.crn-settings-divider{height:1px;background:var(--dsw-alias-border-l1);margin:17px 0 14px}
.crn-settings-hint{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.72;overflow-wrap:anywhere}
.crn-settings-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:14px}
.crn-settings-resolved{margin-top:9px;padding:8px 10px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.65;overflow-wrap:anywhere}
.crn-settings-resolved code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11.5px;color:var(--dsw-alias-label-primary)}
.crn-settings-page .crn-banner{margin-bottom:14px}
@media (max-width:640px){.crn-settings-field-row{grid-template-columns:1fr}}
.crn-home{display:grid;grid-template-columns:minmax(0,1fr) 360px;gap:20px;align-items:start}
.crn-home-main{min-width:0}
.crn-home-side{min-width:0;display:flex;flex-direction:column;gap:16px;position:sticky;top:14px;max-height:calc(100dvh - 190px)}
.crn-home-side>.crn-model-panel{flex:0 0 auto}
.crn-home-side>.crn-history{flex:1 1 auto;min-height:170px;display:flex;flex-direction:column}
.crn-home-side>.crn-history>.crn-section-head{flex:0 0 auto}
.crn-home-side .crn-history-list{flex:1 1 auto;min-height:0;max-height:none}
.crn-model-panel{padding:14px 15px 13px}
.crn-model-panel-compact{margin-bottom:16px}
.crn-model-panel-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.crn-model-panel-title{margin:0;display:flex;align-items:center;gap:7px;min-width:0;font-size:13px;font-weight:640;color:var(--dsw-alias-label-primary)}
.crn-model-panel-tools{display:flex;align-items:center;gap:4px;flex:0 0 auto}
.crn-model-slots{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(290px,100%),1fr));gap:10px;margin-top:12px}
.crn-model-panel-compact .crn-model-slots{grid-template-columns:repeat(auto-fit,minmax(min(290px,100%),1fr))}
.crn-model-summary{display:flex;flex-direction:column;gap:6px;margin-top:11px}
.crn-model-panel-compact .crn-model-summary{flex-direction:row;flex-wrap:wrap;gap:6px 22px}
.crn-model-summary-item{display:flex;align-items:center;gap:7px;min-width:0;font-size:12px;line-height:1.5}
.crn-model-summary-label{flex:0 0 auto;color:var(--dsw-alias-label-secondary)}
.crn-model-summary-value{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);font-weight:560}
.crn-model-panel-foot{display:flex;flex-direction:column;gap:10px;margin-top:12px}
.crn-model-panel-foot .crn-btn{width:100%}
.crn-model-panel-note{display:flex;align-items:flex-start;gap:6px;margin:0;padding-top:11px;border-top:1px solid var(--dsw-alias-border-l1);font-size:11.5px;line-height:1.6;color:var(--dsw-alias-label-secondary)}
.crn-model-panel-note svg{flex:0 0 auto;margin-top:2px}
.crn-home-side .crn-model-controls{display:block}
.crn-home-side .crn-select-model,.crn-home-side .crn-select-effort{display:block;width:100%;min-width:0;max-width:none}
.crn-home-side .crn-select-effort{margin-top:7px}
@media (max-width:1200px){.crn-home{grid-template-columns:minmax(0,1fr)}.crn-home-side{position:static;max-height:none}.crn-home-side .crn-model-controls{display:flex}.crn-home-side .crn-select-model,.crn-home-side .crn-select-effort{width:auto;max-width:100%}.crn-home-side .crn-select-effort{margin-top:0}}
@keyframes crn-spin{to{transform:rotate(360deg)}}
@keyframes crn-indeterminate{0%{left:-40%}100%{left:105%}}
@media (prefers-reduced-motion:reduce){.crn-spinner{animation:none;border-color:var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-brand-primary)}.crn-progress-fill{transition:none}.crn-progress-fill.crn-indeterminate{animation:none;left:0;width:100%;opacity:.55}}
@media (max-width:820px){.crn-shell{padding:24px 20px 64px}.crn-header{gap:12px}.crn-head-tags{display:none}.crn-import,.crn-confirm,.crn-progress,.crn-error-card{padding:22px}.crn-form-row{grid-template-columns:1fr}.crn-grid{grid-template-columns:repeat(auto-fill,minmax(155px,1fr));gap:10px}.crn-result-head{padding:22px}.crn-path-box{margin:0 22px 20px;align-items:flex-start;flex-direction:column;gap:3px}.crn-preview-head{padding:11px 15px}.crn-markdown{padding:18px;font-size:12.5px}.crn-result-foot{padding:14px 20px}.crn-job-state{display:none}.crn-scan-foot{align-items:flex-start;flex-direction:column}.crn-scan-actions{margin-left:0;justify-content:flex-start}.crn-confirm-bar{flex-wrap:wrap}.crn-confirm-actions{flex-wrap:wrap;margin-left:auto}.crn-header .crn-title{font-size:23px}}
@media (max-width:820px){.crn-card.crn-confirm{padding:22px}}
@media (max-width:720px){.crn-form-grid{grid-template-columns:1fr}.crn-profiles-panel{padding:18px}.crn-profile-row{align-items:flex-start;flex-direction:column}.crn-profile-actions{justify-content:flex-start}.crn-path-form{flex-basis:100%}.crn-path-or{display:none}}
`

    function Icon({ name, size = 18, strokeWidth = 1.8 }) {
      const paths = {
        slides: ['M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 13.5z', 'M8 8h8M8 11.2h5', 'M12 16v3M8.5 19.5h7'],
        folder: ['M3 7a2 2 0 0 1 2-2h4l2 2.2h6a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'],
        file: ['M6.5 3.5h7l4 4v11a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z', 'M13.5 3.5v4h4', 'M9 12.5h6M9 16h4.5'],
        video: ['M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5z', 'M10 9l5 3-5 3z'],
        check: ['M5.5 12.5l4.2 4.2L18.5 7.8'],
        checkCircle: ['M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', 'M8 12.3l2.7 2.7 5.5-5.7'],
        alert: ['M12 3.5l9.5 16.5h-19z', 'M12 9.3v5.2M12 17.3v.2'],
        info: ['M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', 'M12 11v5M12 7.8v.2'],
        arrowLeft: ['M19 12H5M11 6l-6 6 6 6'],
        copy: ['M9 8.5A2.5 2.5 0 0 1 11.5 6h6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-6A2.5 2.5 0 0 1 9 16.5z', 'M15 6V5.5A2.5 2.5 0 0 0 12.5 3h-6A2.5 2.5 0 0 0 4 5.5v9A2.5 2.5 0 0 0 6.5 17H8'],
        clock: ['M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', 'M12 7v5l3.2 2'],
        refresh: ['M20 7.5V3.5M20 3.5h-4M20 3.5l-3.2 3.2A8 8 0 1 0 20 13'],
        trash: ['M4.5 7h15M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7', 'M10.2 10.5v5.5M13.8 10.5v5.5'],
        lock: ['M6.5 10.5h11A1.5 1.5 0 0 1 19 12v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7a1.5 1.5 0 0 1 1.5-1.5z', 'M8.5 10.5v-3a3.5 3.5 0 0 1 7 0v3'],
        sparkle: ['M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z', 'M18.5 16v3M17 17.5h3'],
        save: ['M5 4h11l3 3v13H5z', 'M8 4v5h7V4M8 20v-6h8v6'],
        edit: ['M4 20h4l11-11-4-4L4 16z', 'M13.8 6.2l4 4'],
        plus: ['M12 5v14M5 12h14'],
        refreshSmall: ['M20 5v5h-5M4 19v-5h5', 'M6.1 8.2A7 7 0 0 1 18.8 7L20 10M4 14l1.2 3A7 7 0 0 0 17.9 15.8'],
        book: ['M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z', 'M4 19a2.5 2.5 0 0 1 2.5-2.5H20', 'M8 7.5h8M8 11h5'],
      }
      const body = paths[name] || paths.info
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false },
        body.map((d, i) => h('path', { key: i, d })),
      )
    }

    function SidebarGlyph({ size = 20, active = false }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: active ? 2 : 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false },
        h('rect', { x: 3, y: 4, width: 18, height: 12, rx: 2.2 }),
        h('path', { d: 'M12 16v4M8.2 20h7.6M7 8h6.5M7 11h10' }),
      )
    }

    async function request(path, options = {}) {
      const init = { method: options.method || 'GET', credentials: 'same-origin', headers: { accept: 'application/json' } }
      if (options.body !== undefined) {
        init.method = options.method || 'POST'
        init.headers['content-type'] = 'application/json'
        init.body = JSON.stringify(options.body)
      }
      let response
      try {
        response = await fetch(API + path, init)
      } catch {
        throw new Error('无法连接本地插件服务，请确认 DSH 仍在运行后重试。')
      }
      let doc = null
      try {
        doc = await response.json()
      } catch {
        doc = null
      }
      if (!response.ok || !doc || doc.ok === false) {
        const error = new Error(doc?.message || `请求失败（HTTP ${response.status}）`)
        error.status = response.status
        throw error
      }
      return doc
    }

    function formatTimestamp(totalSeconds) {
      const total = Math.max(0, Math.round(Number(totalSeconds) || 0))
      const hours = Math.floor(total / 3600)
      const minutes = Math.floor((total % 3600) / 60)
      const seconds = total % 60
      return [hours, minutes, seconds].map((value) => String(value).padStart(2, '0')).join(':')
    }

    function formatDuration(totalSeconds) {
      const total = Math.max(0, Math.round(Number(totalSeconds) || 0))
      const hours = Math.floor(total / 3600)
      const minutes = Math.floor((total % 3600) / 60)
      const seconds = total % 60
      if (hours > 0) return `${hours} 小时 ${minutes} 分`
      if (minutes > 0) return `${minutes} 分 ${seconds} 秒`
      return `${seconds} 秒`
    }

    function formatBytes(bytes) {
      const value = Number(bytes) || 0
      if (value >= 1024 ** 3) return `${(value / 1024 ** 3).toFixed(2)} GB`
      if (value >= 1024 ** 2) return `${(value / 1024 ** 2).toFixed(1)} MB`
      if (value >= 1024) return `${Math.round(value / 1024)} KB`
      return `${value} B`
    }

    function formatDate(iso) {
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return ''
      const pad = (n) => String(n).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    function statusTone(status) {
      if (status === 'done') return 'success'
      if (status === 'failed') return 'error'
      if (status === 'awaiting_confirmation') return 'warn'
      if (status === 'generating') return 'accent'
      return 'accent'
    }

    function Banner({ kind, message }) {
      const icon = kind === 'error' || kind === 'warn' ? 'alert' : kind === 'success' ? 'checkCircle' : 'info'
      return h('div', { className: `crn-banner crn-banner-${kind}`, role: kind === 'error' ? 'alert' : 'status' }, h(Icon, { name: icon, size: 17 }), h('span', null, message))
    }

    function Header({ t, state }) {
      return h(
        'header',
        { className: 'crn-header' },
        h(
          'div',
          { className: 'crn-brand' },
          h('div', { className: 'crn-mark' }, h(Icon, { name: 'slides', size: 26, strokeWidth: 1.65 })),
          h('div', null, h('h1', { className: 'crn-title' }, t('app.title')), h('p', { className: 'crn-subtitle' }, t('app.subtitle'))),
        ),
        h(
          'div',
          { className: 'crn-head-tags' },
          h('span', { className: 'crn-pill crn-pill-accent' }, h(Icon, { name: 'slides', size: 13 }), t('app.badge')),
          state ? h('span', { className: 'crn-pill', title: t('settings.modelsHint') }, h(Icon, { name: 'sparkle', size: 13 }), t('app.badgeV2')) : null,
        ),
      )
    }

    function ModelSlot({ t, slot, state, pending, onSave }) {
      const preference = state.settings.models?.[slot] ?? null
      const effective = state.models?.[slot] ?? null
      const groups = state.modelCatalog?.groups ?? []
      const currentValue = preference ? `${preference.provider}\u0001${preference.model}` : 'auto'
      const selectedModel = preference ? groups.flatMap((group) => group.models.map((model) => ({ ...model, provider: group.id }))).find((model) => model.provider === preference.provider && model.id === preference.model) : null
      const ready = Boolean(effective?.model && !effective?.error)
      const title = slot === 'text' ? t('model.text') : t('model.vision')
      const hint = slot === 'text' ? t('model.textHint') : t('model.visionHint')
      const disabled = Boolean(pending) || Boolean(state.activeJobId)
      const apply = (value) => {
        if (value === 'auto') {
          onSave({ models: { [slot]: null } })
          return
        }
        const [provider, modelId] = value.split('\u0001')
        const found = groups.find((group) => group.id === provider)?.models.find((model) => model.id === modelId)
        const next = { provider, model: modelId }
        const effort = found?.reasoning?.defaultEffort || found?.reasoning?.efforts?.[0]?.id
        if (effort) next.reasoningEffort = effort
        onSave({ models: { [slot]: next } })
      }
      const efforts = selectedModel?.reasoning?.efforts ?? []
      return h(
        'div',
        { className: 'crn-model-slot' },
        h(
          'div',
          { className: 'crn-model-slot-head' },
          h('span', { className: 'crn-model-slot-title' }, h(Icon, { name: slot === 'text' ? 'file' : 'slides', size: 14 }), title),
          h('span', { className: `crn-dot ${ready ? 'crn-dot-ok' : 'crn-dot-error'}`, role: 'img', 'aria-label': ready ? `${effective.provider} / ${effective.model}` : effective?.error || t('model.unavailable') }),
        ),
        h('span', { className: 'crn-model-slot-hint' }, hint),
        h(
          'div',
          { className: 'crn-model-controls' },
          h(
            'select',
            { className: 'crn-select crn-select-model', 'aria-label': title, value: currentValue, disabled, onChange: (event) => apply(event.target.value) },
            h('option', { value: 'auto' }, `${t('model.follow')}${state.modelCatalog?.default?.model ? `（${state.modelCatalog.default.model}）` : ''}`),
            groups.map((group) =>
              h(
                'optgroup',
                { key: group.id, label: group.name },
                group.models.map((model) => {
                  const incompatible = slot === 'vision' && Array.isArray(model.inputModalities) && !model.inputModalities.includes('image')
                  return h('option', { key: model.id, value: `${group.id}\u0001${model.id}`, disabled: incompatible }, `${model.name || model.id}${model.name && model.name !== model.id ? ` · ${model.id}` : ''}${incompatible ? `（${t('model.noImage')}）` : ''}`)
                }),
              ),
            ),
          ),
          preference && efforts.length
            ? h(
                'select',
                { className: 'crn-select crn-select-effort', 'aria-label': t('model.reasoning'), value: preference.reasoningEffort || selectedModel?.reasoning?.defaultEffort || efforts[0].id, disabled, onChange: (event) => onSave({ models: { [slot]: { ...preference, reasoningEffort: event.target.value } } }) },
                efforts.map((effort) => h('option', { key: effort.id, value: effort.id }, `${t('model.reasoning')}：${effort.name || effort.id}`)),
              )
            : null,
        ),
      )
    }

    function ModelPanel({ t, state, pending, onSave, compact, open, onToggle, onOpenProfiles, profilesOpen }) {
      const groups = state.modelCatalog?.groups ?? []
      const summaryItem = (slot) => {
        const effective = state.models?.[slot] ?? null
        const ready = Boolean(effective?.model && !effective?.error)
        const label = slot === 'text' ? t('model.text') : t('model.vision')
        const detail = ready ? `${effective.provider} / ${effective.model}` : effective?.error || t('model.unavailable')
        const found = ready ? groups.flatMap((group) => group.models.map((model) => ({ ...model, provider: group.id }))).find((model) => model.provider === effective.provider && model.id === effective.model) : null
        const value = ready ? found?.name || effective.model : t('model.unavailable')
        return h(
          'span',
          { key: slot, className: 'crn-model-summary-item', title: detail },
          h('span', { className: `crn-dot ${ready ? 'crn-dot-ok' : 'crn-dot-error'}`, 'aria-hidden': true }),
          h('span', { className: 'crn-model-summary-label' }, label),
          h('span', { className: 'crn-model-summary-value' }, value),
        )
      }
      const profilesButton = h(
        'button',
        { type: 'button', className: 'crn-btn crn-btn-sm', onClick: onOpenProfiles, 'aria-expanded': Boolean(profilesOpen), title: t('profiles.title') },
        h(Icon, { name: 'book', size: 15 }),
        `${t('settings.profiles')}（${state.profiles.length}）`,
      )
      const toggleButton = h(
        'button',
        { type: 'button', className: 'crn-btn crn-btn-sm', onClick: onToggle, 'aria-expanded': Boolean(open), 'aria-controls': 'crn-model-body' },
        open ? t('common.collapse') : t('common.expand'),
      )
      return h(
        'section',
        { className: `crn-card crn-model-panel${compact ? ' crn-model-panel-compact' : ''}`, 'aria-label': t('settings.modelsPanel') },
        h(
          'div',
          { className: 'crn-model-panel-head' },
          h('h2', { className: 'crn-model-panel-title' }, h(Icon, { name: 'sparkle', size: 15 }), t('settings.modelsPanel')),
          h('div', { className: 'crn-model-panel-tools' }, compact ? profilesButton : null, toggleButton),
        ),
        open
          ? h('div', { className: 'crn-model-slots', id: 'crn-model-body' }, h(ModelSlot, { t, slot: 'text', state, pending, onSave }), h(ModelSlot, { t, slot: 'vision', state, pending, onSave }))
          : h('div', { className: 'crn-model-summary', id: 'crn-model-body' }, summaryItem('text'), summaryItem('vision')),
        compact
          ? null
          : h(
              'div',
              { className: 'crn-model-panel-foot' },
              profilesButton,
              h('p', { className: 'crn-model-panel-note' }, h(Icon, { name: 'info', size: 13 }), t('settings.movedHint')),
            ),
      )
    }

    function NativeSettings({ t }) {
      const [state, setState] = useState(null)
      const [error, setError] = useState('')
      const [notice, setNotice] = useState('')
      const [pending, setPending] = useState('')
      const [draftWorkspace, setDraftWorkspace] = useState('')
      const [draftFolder, setDraftFolder] = useState('')
      const [draftVideo, setDraftVideo] = useState('')
      const mounted = useRef(true)

      const applyState = (next) => {
        if (!mounted.current) return
        setState(next)
        setDraftWorkspace(next.settings.defaultOutputWorkspace)
        setDraftFolder(next.settings.outputDir)
        setDraftVideo(next.settings.defaultVideoFolder)
      }

      useEffect(() => {
        mounted.current = true
        request('/state').then((next) => {
          if (mounted.current) {
            setError('')
            applyState(next)
          }
        }).catch((reason) => {
          if (mounted.current) setError(String(reason?.message || reason))
        })
        return () => {
          mounted.current = false
        }
      }, [])

      const save = async (kind, patch, message) => {
        if (pending) return false
        setPending(kind)
        setError('')
        setNotice('')
        try {
          const next = await request('/settings', { body: patch })
          applyState(next)
          setNotice(message)
          return true
        } catch (reason) {
          if (mounted.current) setError(String(reason?.message || reason))
          return false
        } finally {
          if (mounted.current) setPending('')
        }
      }

      if (!state) {
        return h('div', { className: 'crn-settings-page' }, h('style', null, CSS), error ? h(Banner, { kind: 'error', message: error }) : h('div', { className: 'crn-loading' }, h('span', { className: 'crn-spinner crn-spinner-sm', 'aria-hidden': true }), t('settings.loading')))
      }
      const busy = Boolean(pending) || Boolean(state.activeJobId)
      const settings = state.settings
      const frameworkChanged = draftWorkspace !== settings.defaultOutputWorkspace || draftFolder.trim().replace(/\\/g, '/') !== settings.outputDir
      const videoChanged = draftVideo.trim() !== settings.defaultVideoFolder
      const resolvedOutput = `${draftWorkspace}\\${draftFolder.trim().replace(/\//g, '\\')}`
      return h(
        'div',
        { className: 'crn-settings-page' },
        h('style', null, CSS),
        h('h2', { className: 'crn-settings-page-title' }, t('settings.navLabel')),
        h('p', { className: 'crn-settings-page-intro' }, t('settings.pageIntro')),
        error ? h(Banner, { kind: 'error', message: error }) : null,
        notice ? h(Banner, { kind: 'success', message: notice }) : null,
        h(
          'section',
          { className: 'crn-settings-section', 'aria-labelledby': 'crn-native-workspace-title' },
          h('div', { className: 'crn-settings-section-head', id: 'crn-native-workspace-title' }, h(Icon, { name: 'save', size: 17 }), t('settings.workspaceTitle')),
          h(
            'form',
            { onSubmit: (event) => { event.preventDefault(); if (!pending) save('workspace', { defaultOutputWorkspace: draftWorkspace, outputDir: draftFolder }, t('settings.workspaceSaved')) } },
            h(
              'div',
              { className: 'crn-settings-field-row' },
              h('div', { className: 'crn-settings-field' }, h('label', { htmlFor: 'crn-native-output-ws' }, t('settings.outputWorkspace')), h('select', { id: 'crn-native-output-ws', className: 'crn-select', value: draftWorkspace, onChange: (event) => setDraftWorkspace(event.target.value), disabled: Boolean(pending) }, state.workspaces.map((workspace) => h('option', { key: workspace.path, value: workspace.path }, `${workspace.title} · ${workspace.path}`)))),
              h('div', { className: 'crn-settings-field' }, h('label', { htmlFor: 'crn-native-save-folder' }, t('settings.folder')), h('input', { id: 'crn-native-save-folder', className: 'crn-input', value: draftFolder, onChange: (event) => setDraftFolder(event.target.value), placeholder: t('settings.hint'), disabled: Boolean(pending), spellCheck: false, maxLength: 180, autoComplete: 'off' })),
            ),
            h('div', { className: 'crn-settings-resolved', title: resolvedOutput }, t('confirm.target'), '：', h('code', null, resolvedOutput)),
            h('p', { className: 'crn-settings-hint', style: { marginTop: 9 } }, t('settings.outputHint')),
            h('div', { className: 'crn-settings-actions' }, h('button', { type: 'submit', className: 'crn-btn crn-btn-primary crn-btn-sm', disabled: !frameworkChanged || Boolean(pending) }, pending === 'workspace' ? h('span', { className: 'crn-spinner crn-spinner-sm', 'aria-hidden': true }) : h(Icon, { name: 'check', size: 15 }), t('settings.save'))),
          ),
          h('div', { className: 'crn-settings-divider' }),
          h('div', { className: 'crn-settings-field' }, h('label', { htmlFor: 'crn-native-runtime-ws' }, t('settings.runtimeWorkspace')), h('select', { id: 'crn-native-runtime-ws', className: 'crn-select', value: settings.runtimeWorkspace, disabled: busy, onChange: (event) => save('runtime', { runtimeWorkspace: event.target.value }, t('settings.workspaceSaved')) }, state.workspaces.map((workspace) => h('option', { key: workspace.path, value: workspace.path }, `${workspace.title} · ${workspace.path}`))), h('p', { className: 'crn-settings-hint' }, t('settings.runtimeRowHint'))),
        ),
        h(
          'section',
          { className: 'crn-settings-section', 'aria-labelledby': 'crn-native-video-title' },
          h('div', { className: 'crn-settings-section-head', id: 'crn-native-video-title' }, h(Icon, { name: 'folder', size: 17 }), t('settings.videoTitle'), h('span', { className: 'crn-pill' }, t('settings.suggestedTag'))),
          h(
            'form',
            { onSubmit: (event) => { event.preventDefault(); if (!pending) save('video', { defaultVideoFolder: draftVideo }, t('settings.videoSaved')) } },
            h('div', { className: 'crn-settings-field' }, h('label', { htmlFor: 'crn-native-video-folder' }, t('settings.videoLabel')), h('input', { id: 'crn-native-video-folder', className: 'crn-input', value: draftVideo, onChange: (event) => setDraftVideo(event.target.value), placeholder: settings.suggestedVideoFolder, disabled: Boolean(pending), spellCheck: false, autoComplete: 'off', maxLength: 1000 })),
            h('p', { className: 'crn-settings-hint', style: { marginTop: 9 } }, t('settings.videoHint')),
            h(
              'div',
              { className: 'crn-settings-actions' },
              h('button', { type: 'submit', className: 'crn-btn crn-btn-primary crn-btn-sm', disabled: !draftVideo.trim() || !videoChanged || Boolean(pending) }, pending === 'video' ? h('span', { className: 'crn-spinner crn-spinner-sm', 'aria-hidden': true }) : h(Icon, { name: 'save', size: 15 }), pending === 'video' ? t('settings.saving') : t('settings.saveVideo')),
              h('button', { type: 'button', className: 'crn-btn crn-btn-sm', disabled: Boolean(pending) || draftVideo === settings.suggestedVideoFolder, onClick: () => save('video-reset', { defaultVideoFolder: settings.suggestedVideoFolder }, t('settings.videoSaved')) }, h(Icon, { name: 'refreshSmall', size: 15 }), t('settings.resetDownloads')),
            ),
          ),
        ),
      )
    }

    function ProfileManager({ t, state, pending, onSave, onDelete, onClose, onCalibrate, onClearMarkers }) {
      const [editing, setEditing] = useState(null)
      const [markerPath, setMarkerPath] = useState('')
      const busy = Boolean(pending)
      const workspaceName = (path) => state.workspaces.find((workspace) => workspace.path.toLowerCase() === String(path).toLowerCase())?.title || path
      const policyLabel = (policy) => policy === 'all' ? t('profiles.allTag') : policy === 'text' ? t('profiles.textTag') : t('profiles.autoTag')
      const markedProfile = editing?.id ? state.profiles.find((profile) => profile.id === editing.id) : null
      const blank = () => ({ course: '', aliases: '', workspacePath: state.settings.defaultOutputWorkspace, folder: `${state.settings.outputDir}/`, visionPolicy: 'auto', instructions: '', enabled: true, autoGenerate: false })
      const beginEdit = (profile) => setEditing({ id: profile.id, course: profile.course, aliases: (profile.aliases ?? []).join('，'), workspacePath: profile.workspacePath, folder: profile.folder, visionPolicy: profile.visionPolicy || 'auto', instructions: profile.instructions || '', enabled: profile.enabled !== false, autoGenerate: profile.autoGenerate === true })
      const save = async (event) => {
        event.preventDefault()
        if (!editing || busy) return
        const payload = { course: editing.course, aliases: editing.aliases.split(/[,，;；\n]+/).map((item) => item.trim()).filter(Boolean), workspacePath: editing.workspacePath, folder: editing.folder, visionPolicy: editing.visionPolicy, instructions: editing.instructions, enabled: editing.enabled, autoGenerate: editing.autoGenerate === true }
        if (editing.id) payload.id = editing.id
        const saved = await onSave(payload)
        if (saved) setEditing(null)
      }
      return h(
        'section',
        { className: 'crn-card crn-profiles-panel', 'aria-labelledby': 'crn-profiles-title' },
        h(
          'div',
          { className: 'crn-profiles-head' },
          h('div', null, h('h2', { className: 'crn-h2', id: 'crn-profiles-title' }, h(Icon, { name: 'book', size: 19 }), ' ', t('profiles.title')), h('p', { className: 'crn-muted' }, t('profiles.subtitle'))),
          h('button', { type: 'button', className: 'crn-btn crn-btn-sm', onClick: onClose }, t('profiles.cancel')),
        ),
        editing
          ? h(
              'form',
              { className: 'crn-profile-form', onSubmit: save },
              h(
                'div',
                { className: 'crn-form-grid' },
                h('div', { className: 'crn-field-inline' }, h('label', { htmlFor: 'crn-profile-course' }, t('profiles.name')), h('input', { id: 'crn-profile-course', className: 'crn-input', value: editing.course, onChange: (event) => setEditing({ ...editing, course: event.target.value }), placeholder: t('profiles.namePlaceholder'), maxLength: 80, disabled: busy, autoFocus: true })),
                h('div', { className: 'crn-field-inline' }, h('label', { htmlFor: 'crn-profile-aliases' }, t('profiles.aliases')), h('input', { id: 'crn-profile-aliases', className: 'crn-input', value: editing.aliases, onChange: (event) => setEditing({ ...editing, aliases: event.target.value }), placeholder: t('profiles.aliasesPlaceholder'), disabled: busy }), h('span', { className: 'crn-model-slot-hint' }, t('profiles.aliasesHint'))),
                h('div', { className: 'crn-field-inline' }, h('label', { htmlFor: 'crn-profile-workspace' }, t('profiles.workspace')), h('select', { id: 'crn-profile-workspace', className: 'crn-select', value: editing.workspacePath, onChange: (event) => setEditing({ ...editing, workspacePath: event.target.value }), disabled: busy }, state.workspaces.map((workspace) => h('option', { key: workspace.path, value: workspace.path }, `${workspace.title} · ${workspace.path}`)))),
                h('div', { className: 'crn-field-inline' }, h('label', { htmlFor: 'crn-profile-folder' }, t('profiles.folder')), h('input', { id: 'crn-profile-folder', className: 'crn-input', value: editing.folder, onChange: (event) => setEditing({ ...editing, folder: event.target.value }), placeholder: t('settings.hint'), disabled: busy, spellCheck: false })),
                h('div', { className: 'crn-field-inline' }, h('label', { htmlFor: 'crn-profile-policy' }, t('profiles.policy')), h('select', { id: 'crn-profile-policy', className: 'crn-select', value: editing.visionPolicy, onChange: (event) => setEditing({ ...editing, visionPolicy: event.target.value }), disabled: busy }, h('option', { value: 'auto' }, t('profiles.policyAuto')), h('option', { value: 'all' }, t('profiles.policyAll')), h('option', { value: 'text' }, t('profiles.policyText')))),
                h('div', { className: 'crn-field-inline', style: { justifyContent: 'flex-end' } }, h('label', { className: 'crn-check-inline' }, h('input', { type: 'checkbox', checked: editing.enabled, onChange: (event) => setEditing({ ...editing, enabled: event.target.checked }), disabled: busy }), t('profiles.enabled')), markedProfile?.hasMarkers ? h('label', { className: 'crn-check-inline' }, h('input', { type: 'checkbox', checked: editing.autoGenerate === true, onChange: (event) => setEditing({ ...editing, autoGenerate: event.target.checked }), disabled: busy }), t('profiles.autoLabel')) : null),
              ),
              h('div', { className: 'crn-field-inline' }, h('label', { htmlFor: 'crn-profile-instructions' }, t('profiles.instructions')), h('textarea', { id: 'crn-profile-instructions', className: 'crn-textarea', value: editing.instructions, onChange: (event) => setEditing({ ...editing, instructions: event.target.value }), placeholder: t('profiles.instructionsPlaceholder'), maxLength: 8000, disabled: busy }), h('span', { className: 'crn-model-slot-hint' }, t('profiles.instructionsHint'))),
              h('div', { className: 'crn-marker-box' }, h('span', { className: 'crn-marker-box-title' }, h(Icon, { name: 'slides', size: 15 }), t('profiles.markersTitle')), markedProfile?.hasMarkers ? h('div', { className: 'crn-onclick-hint' }, t('profiles.markersReady').replace('{n}', markedProfile.markerSummary?.markers?.length || 0).replace('{names}', (markedProfile.markerSummary?.markers || []).map((marker) => marker.name).join('、') || '自定义区域')) : h('div', { className: 'crn-onclick-hint' }, editing.id ? t('profiles.markersNone') : t('profiles.instructionsHint')), editing.id ? h(React.Fragment, null, h('span', { className: 'crn-onclick-hint' }, t('profiles.markersCalibrateHint')), h('div', { className: 'crn-marker-row' }, h('input', { className: 'crn-input', value: markerPath, onChange: (event) => setMarkerPath(event.target.value), placeholder: t('profiles.markersPlaceholder'), 'aria-label': t('profiles.markersPath'), disabled: busy }), h('button', { type: 'button', className: 'crn-btn crn-btn-sm', disabled: busy || !markerPath.trim(), onClick: async () => { const ok = await onCalibrate(editing.id, { imagePath: markerPath.trim(), enableAuto: true }); if (ok) { setMarkerPath(''); setEditing({ ...editing, autoGenerate: true }) } } }, pending === 'marker-calibrate' ? t('profiles.calibrating') : t('profiles.calibrate')), markedProfile?.hasMarkers ? h('button', { type: 'button', className: 'crn-btn crn-btn-ghost crn-btn-danger crn-btn-sm', disabled: busy, onClick: async () => { const ok = await onClearMarkers(editing.id); if (ok) setEditing({ ...editing, autoGenerate: false }) } }, t('profiles.clearMarkers')) : null), h('span', { className: 'crn-onclick-hint' }, t('profiles.autoHint'))) : null),
              h('div', { className: 'crn-profile-form-foot' }, h('span', { className: 'crn-model-slot-hint' }, t('settings.modelsHint')), h('div', { className: 'crn-profile-actions' }, h('button', { type: 'button', className: 'crn-btn crn-btn-sm', onClick: () => setEditing(null), disabled: busy }, t('profiles.cancel')), h('button', { type: 'submit', className: 'crn-btn crn-btn-primary crn-btn-sm', disabled: busy }, pending === 'profile-save' ? h('span', { className: 'crn-spinner crn-spinner-sm', 'aria-hidden': true }) : h(Icon, { name: 'save', size: 14 }), pending === 'profile-save' ? t('profiles.saving') : t('profiles.save')))),
            )
          : h(
              React.Fragment,
              null,
              h(
                'div',
                { className: 'crn-profiles-list' },
                state.profiles.length === 0 ? h('div', { className: 'crn-empty' }, t('profiles.empty')) : null,
                state.profiles.map((profile) =>
                  h(
                    'div',
                    { key: profile.id, className: 'crn-profile-row' },
                    h(
                      'div',
                      { className: 'crn-profile-main' },
                      h('div', { className: 'crn-profile-name' }, profile.course, profile.builtin ? h('span', { className: 'crn-pill' }, t('profiles.builtin')) : null, h('span', { className: 'crn-pill crn-pill-accent' }, policyLabel(profile.visionPolicy)), profile.oneClickReady ? h('span', { className: 'crn-pill crn-pill-success' }, h(Icon, { name: 'sparkle', size: 12 }), t('profiles.autoTagOn')) : profile.hasMarkers ? h('span', { className: 'crn-pill' }, t('profiles.autoTagMarked')) : null, profile.enabled === false ? h('span', { className: 'crn-pill crn-pill-warn' }, t('profiles.disabledTag')) : null),
                      h('div', { className: 'crn-profile-meta' }, `${workspaceName(profile.workspacePath)} / ${profile.folder}`, profile.aliases?.length ? ` · ${t('profiles.aliases')}：${profile.aliases.join('、')}` : '', profile.hasMarkers ? ` · ${t('profiles.markersTitle')}：${(profile.markerSummary?.markers || []).map((marker) => marker.name).join('、')}` : ''),
                      h('div', { className: 'crn-profile-excerpt' }, profile.instructions || '—'),
                    ),
                    h('div', { className: 'crn-profile-actions' }, h('button', { type: 'button', className: 'crn-btn crn-btn-sm', onClick: () => beginEdit(profile), disabled: busy }, h(Icon, { name: 'edit', size: 14 }), t('profiles.edit')), h('button', { type: 'button', className: 'crn-btn crn-btn-ghost crn-btn-danger crn-btn-sm', onClick: () => onDelete(profile), disabled: busy }, h(Icon, { name: 'trash', size: 14 }), t('profiles.delete'))),
                  ),
                ),
              ),
              h('div', { className: 'crn-detect-note', style: { marginBottom: 14 } }, h('strong', null, t('profiles.defaultTitle')), ` — ${t('profiles.defaultDesc')}`),
              h('button', { type: 'button', className: 'crn-btn crn-btn-primary', onClick: () => setEditing(blank()), disabled: busy }, h(Icon, { name: 'plus', size: 16 }), t('profiles.new')),
            ),
      )
    }

    function History({ t, jobs, onSelect }) {
      if (!jobs?.length) return null
      return h(
        'section',
        { className: 'crn-card crn-history', 'aria-label': t('history.title') },
        h('h2', { className: 'crn-section-head' }, h(Icon, { name: 'clock', size: 15 }), t('history.title'), h('span', { className: 'crn-pill', style: { marginLeft: 2 } }, String(jobs.length))),
        h(
          'div',
          { className: 'crn-history-list' },
          jobs.map((job) =>
            h(
              'button',
              { key: job.id, type: 'button', className: 'crn-history-row', onClick: () => onSelect(job.id) },
              h(
                'span',
                { className: 'crn-history-copy' },
                h('span', { className: 'crn-history-name', title: job.video?.name || job.id }, job.video?.name || job.id),
                h(
                  'span',
                  {
                    className: 'crn-history-meta',
                    title: [
                      formatDate(job.createdAt),
                      job.slideCount ? `${job.slideCount} ${t('history.slides')}` : '',
                      job.video?.durationSeconds ? formatDuration(job.video.durationSeconds) : '',
                    ].filter(Boolean).join(' · '),
                  },
                  [
                    formatDate(job.createdAt),
                    job.slideCount ? `${job.slideCount} ${t('history.slides')}` : '',
                  ].filter(Boolean).join(' · '),
                ),
              ),
              h('span', { className: `crn-pill crn-pill-${statusTone(job.status)}` }, t(`status.${job.status}`)),
            ),
          ),
        ),
      )
    }

    function ImportView({ t, state, pickDirectory, onStart, pending, onSaveSettings }) {
      const [scanning, setScanning] = useState(false)
      const [scan, setScan] = useState(null)
      const [chosen, setChosen] = useState('')
      const [localError, setLocalError] = useState('')
      const [folderPath, setFolderPath] = useState('')
      const startingManual = pending === 'create'
      const startingAuto = pending === 'oneclick'
      const starting = startingManual || startingAuto
      const selectableProfiles = (state.profiles ?? []).filter((profile) => profile.enabled !== false)
      const selectedProfile = selectableProfiles.find((profile) => profile.id === state.settings.lastCourseId) || selectableProfiles[0] || null
      const chosenFile = scan?.files?.find((file) => file.path === chosen) || null

      const scanFolder = async (directory) => {
        setLocalError('')
        setScanning(true)
        try {
          const result = await request('/scan', { body: { directory } })
          setScan(result)
          setFolderPath(result.directory || directory)
          setChosen(result.files?.[0]?.path || '')
        } catch (error) {
          setLocalError(error.message)
        } finally {
          setScanning(false)
        }
      }

      const chooseFolder = async () => {
        setLocalError('')
        if (typeof pickDirectory !== 'function') {
          setLocalError(t('import.noPicker'))
          return
        }
        let directory
        try {
          directory = await pickDirectory()
        } catch (error) {
          setLocalError(String(error?.message || error))
          return
        }
        if (!directory) return
        await scanFolder(directory)
      }

      const defaultVideoFolder = state.settings.defaultVideoFolder || ''
      useEffect(() => {
        if (defaultVideoFolder) void scanFolder(defaultVideoFolder)
      }, [defaultVideoFolder])

      return h(
        'section',
        { className: 'crn-card crn-import', 'aria-labelledby': 'crn-import-title' },
          h(
            'div',
            { className: 'crn-import-head' },
            h('div', { className: 'crn-import-icon' }, h(Icon, { name: 'video', size: 27, strokeWidth: 1.65 })),
            h(
              'div',
              null,
              h('h2', { className: 'crn-h2', id: 'crn-import-title' }, t('import.title')),
              h('p', { className: 'crn-muted' }, t('import.desc')),
            ),
          ),
          localError ? h('div', { style: { marginTop: 17, marginBottom: 0 } }, h(Banner, { kind: 'error', message: localError })) : null,
          h(
            'div',
            { className: 'crn-onclick-setup' },
            h(
              'div',
              { className: 'crn-onclick-row' },
              h('span', { className: 'crn-control-label' }, h(Icon, { name: 'book', size: 15 }), t('oneclick.course')),
              h(
                'select',
                { className: 'crn-select', value: selectedProfile?.id || '', disabled: Boolean(pending) || selectableProfiles.length === 0, onChange: (event) => onSaveSettings({ lastCourseId: event.target.value }), 'aria-label': t('oneclick.course') },
                selectableProfiles.length === 0 ? h('option', { value: '' }, t('oneclick.select')) : null,
                selectableProfiles.map((profile) => h('option', { key: profile.id, value: profile.id }, `${profile.course} · ${profile.oneClickReady ? t('oneclick.ready') : profile.hasMarkers ? t('oneclick.disabled') : t('oneclick.notCalibrated')}`)),
              ),
              selectedProfile?.oneClickReady ? h('span', { className: 'crn-pill crn-pill-success' }, h(Icon, { name: 'sparkle', size: 12 }), t('oneclick.ready')) : h('span', { className: 'crn-pill crn-pill-warn' }, selectedProfile?.autoGenerate ? t('oneclick.notCalibrated') : t('oneclick.disabled')),
            ),
            h('span', { className: 'crn-onclick-hint' }, selectedProfile?.oneClickReady ? t('oneclick.readyHint') : selectedProfile?.autoGenerate ? t('oneclick.noMarkerHint') : t('oneclick.disabledHint')),
            selectedProfile?.oneClickReady ? h('span', { className: 'crn-onclick-hint' }, h(Icon, { name: 'lock', size: 12 }), ' ', t('oneclick.filterNote')) : null,
          ),
          h(
            'div',
            { className: 'crn-import-actions' },
            h(
              'button',
              { type: 'button', className: `crn-btn${scan ? '' : ' crn-btn-primary'}`, onClick: chooseFolder, disabled: scanning || starting || pending === 'settings' },
              scanning ? h('span', { className: 'crn-spinner crn-spinner-sm', 'aria-hidden': true }) : h(Icon, { name: 'folder', size: 16 }),
              scanning ? t('import.choosing') : scan ? t('import.rescan') : t('import.choose'),
            ),
            h(
              'form',
              { className: 'crn-path-form', onSubmit: (event) => { event.preventDefault(); if (folderPath.trim() && !scanning && !starting) scanFolder(folderPath.trim()) } },
              h('span', { className: 'crn-path-or' }, t('import.orPath')),
              h('input', { className: 'crn-input', value: folderPath, onChange: (event) => setFolderPath(event.target.value), placeholder: t('import.pathPlaceholder'), 'aria-label': t('import.pathPlaceholder'), spellCheck: false, autoComplete: 'off', disabled: scanning || starting }),
              h('button', { type: 'submit', className: 'crn-btn crn-btn-sm', disabled: !folderPath.trim() || scanning || starting }, scanning ? t('import.scanning') : t('import.readPath')),
            ),
          ),
          scan
            ? h(
                'div',
                { className: 'crn-scan' },
                h(
                  'div',
                  { className: 'crn-scan-head' },
                  h('div', { className: 'crn-scan-dir', title: scan.directory }, h('strong', null, t('import.dirLabel')), scan.directory),
                  h('span', { className: 'crn-scan-count' }, `${scan.files.length}${scan.truncated ? '+' : ''} ${t('import.count')}`),
                ),
                scan.files.length === 0
                  ? h('div', { className: 'crn-empty' }, h('strong', null, t('import.emptyTitle')), t('import.emptyDesc'))
                  : h(
                      React.Fragment,
                      null,
                      h(
                        'div',
                        { className: 'crn-file-list', role: 'group', 'aria-label': t('import.pickOne') },
                        scan.files.slice(0, 200).map((file) =>
                          h(
                            'button',
                            { key: file.path, type: 'button', 'aria-pressed': chosen === file.path ? 'true' : 'false', className: 'crn-file-row', onClick: () => setChosen(file.path) },
                            h('span', { className: 'crn-file-icon' }, h(Icon, { name: 'file', size: 18 })),
                            h('span', { className: 'crn-file-copy' }, h('span', { className: 'crn-file-name', title: file.name }, file.name), h('span', { className: 'crn-file-meta' }, `${formatBytes(file.size)} · ${formatDate(file.modifiedAt)}`)),
                            h('span', { className: 'crn-radio', 'aria-hidden': true }, chosen === file.path ? h(Icon, { name: 'check', size: 12, strokeWidth: 2.6 }) : null),
                          ),
                        ),
                      ),
                      h(
                        'div',
                        { className: 'crn-scan-foot' },
                        h('p', { className: 'crn-scan-picked', title: chosenFile ? chosenFile.name : undefined }, chosenFile ? [h('strong', { key: 'label' }, t('import.selectedLabel')), chosenFile.name] : t('import.noneSelected')),
                        h(
                          'div',
                          { className: 'crn-scan-actions' },
                          h(
                            'button',
                            { type: 'button', className: `crn-btn ${selectedProfile?.oneClickReady ? '' : 'crn-btn-primary'}`, disabled: !chosen || Boolean(pending), onClick: () => chosen && onStart(chosen) },
                            startingManual ? h('span', { className: 'crn-spinner crn-spinner-sm', 'aria-hidden': true }) : h(Icon, { name: 'slides', size: 16 }),
                            startingManual ? t('import.starting') : selectedProfile?.oneClickReady ? t('oneclick.manual') : t('import.start'),
                          ),
                          selectedProfile?.oneClickReady ? h(
                            'button',
                            { type: 'button', className: 'crn-btn crn-btn-primary', disabled: !chosen || Boolean(pending), onClick: () => chosen && onStart(chosen, { auto: true, courseProfileId: selectedProfile.id }) },
                            startingAuto ? h('span', { className: 'crn-spinner crn-spinner-sm', 'aria-hidden': true }) : h(Icon, { name: 'sparkle', size: 16 }),
                            startingAuto ? t('oneclick.starting') : t('oneclick.button'),
                          ) : null,
                        ),
                      ),
                    ),
              )
            : null,
          h(
            'div',
            { className: 'crn-import-tip' },
            h('span', { className: 'crn-tip-line' }, h(Icon, { name: 'lock', size: 14 }), t('import.privacy')),
            h('span', { className: 'crn-tip-line' }, h(Icon, { name: 'folder', size: 14 }), t('import.defaultFolderHint')),
            h('span', { className: 'crn-tip-line' }, h(Icon, { name: 'info', size: 14 }), t('import.catTip')),
          ),
      )
    }

    function ProgressView({ t, job, pending, onCancel }) {
      const progress = job.progress
      const determinate = progress?.mode === 'determinate'
      const percent = determinate ? Math.max(0, Math.min(100, Number(progress.percent) || 0)) : 0
      const extracting = job.status === 'extracting'
      const cancelling = pending === 'cancel'
      return h(
        'section',
        { className: 'crn-card crn-progress', 'aria-live': 'polite' },
        h(
          'div',
          { className: 'crn-progress-head' },
          h('span', { className: 'crn-spinner', 'aria-hidden': true }),
          h(
            'div',
            { className: 'crn-progress-copy' },
            h('div', { className: 'crn-progress-label' }, extracting ? t('progress.extractingTitle') : t('progress.generatingTitle')),
            h('h2', { className: 'crn-progress-title' }, job.label || t('common.processing')),
            progress?.detail ? h('p', { className: 'crn-progress-detail' }, progress.detail) : null,
          ),
        ),
        h(
          'div',
          { className: 'crn-progress-track-wrap' },
          h(
            'div',
            { className: 'crn-progress-track', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': determinate ? percent : undefined, 'aria-valuetext': determinate ? `${percent}%` : undefined },
            h('div', { className: `crn-progress-fill${determinate ? '' : ' crn-indeterminate'}`, style: determinate ? { width: `${percent}%` } : undefined }),
          ),
          h(
            'div',
            { className: 'crn-progress-numbers' },
            h('span', null, job.id),
            determinate ? h('strong', null, `${percent}%`) : h('span', null, t('common.processing')),
          ),
        ),
        h(
          'div',
          { className: 'crn-progress-foot' },
          h(
            'div',
            { className: 'crn-progress-notes' },
            h('span', null, h(Icon, { name: extracting || job.phase === 'ocr' || job.phase === 'filtering' ? 'lock' : 'sparkle', size: 13 }), extracting || job.phase === 'filtering' ? t('progress.localNote') : job.phase === 'ocr' ? t('progress.ocrNote') : `${t('progress.modelNote')} · ${t('result.textModel')} ${job.models?.text?.model || '—'}${job.visionPolicy === 'text' ? '' : ` · ${t('result.visionModel')} ${job.models?.vision?.model || '—'}`}`),
            h('span', null, h(Icon, { name: 'info', size: 13 }), t('progress.wait')),
          ),
          h('button', { type: 'button', className: 'crn-btn crn-btn-sm', onClick: onCancel, disabled: cancelling }, cancelling ? t('progress.cancelling') : t('progress.cancel')),
        ),
      )
    }

    function ConfirmView({ t, job, state, pending, onGenerate, onRetryExtract, onDelete, onSaveDraft, onManageProfiles }) {
      const [selected, setSelected] = useState(() => new Set(job.selection ?? job.slides.map((slide) => slide.id)))
      const [course, setCourse] = useState(job.course || job.defaultCourse || '')
      const [lecture, setLecture] = useState(job.lecture || job.defaultLecture || '')
      const [showInstructions, setShowInstructions] = useState(false)
      const slidesRef = useRef(job.slides)
      slidesRef.current = job.slides
      const draftInitialized = useRef(false)
      const allSelected = selected.size === job.slides.length
      const generating = pending === 'generate'
      const profiles = state.profiles ?? []
      const key = course.trim().toLocaleLowerCase('zh-CN').replace(/[\s·・\-—_]+/g, '')
      const matched = key ? profiles.find((profile) => profile.enabled !== false && [profile.course, ...(profile.aliases ?? [])].some((name) => String(name).trim().toLocaleLowerCase('zh-CN').replace(/[\s·・\-—_]+/g, '') === key)) : null
      const policy = matched?.visionPolicy || 'auto'
      const textReady = Boolean(state.models?.text?.model && !state.models?.text?.error)
      const visionReady = Boolean(state.models?.vision?.model && !state.models?.vision?.error)
      const needsVision = policy !== 'text'
      const modelReady = textReady && (!needsVision || visionReady)
      const targetWorkspace = matched ? matched.workspacePath : state.settings.defaultOutputWorkspace
      const targetWorkspaceTitle = state.workspaces.find((workspace) => workspace.path.toLowerCase() === String(targetWorkspace).toLowerCase())?.title || targetWorkspace
      const courseFolder = course.trim().replace(/[<>:"/\\|?*]+/g, ' ').trim()
      const targetFolder = matched ? matched.folder : [state.settings.outputDir, courseFolder].filter(Boolean).join('/')
      const targetText = `${targetWorkspace}\\${targetFolder.replace(/\//g, '\\')}`
      const detection = job.detection || {}
      const mergedAnimations = Number(detection.progressiveMerged) || 0
      const lowInformation = Number(detection.lowInformation) || 0

      // Persist the review draft so unchecking frames or typing a title is not
      // lost if the user opens another page or returns to the importer.
      useEffect(() => {
        if (!draftInitialized.current) {
          draftInitialized.current = true
          return undefined
        }
        const payload = { slideIds: slidesRef.current.filter((slide) => selected.has(slide.id)).map((slide) => slide.id), course, lecture }
        const timer = setTimeout(() => onSaveDraft(job.id, payload), 300)
        return () => {
          clearTimeout(timer)
          onSaveDraft(job.id, payload)
        }
      }, [selected, course, lecture, job.id, onSaveDraft])

      const toggle = (id) => setSelected((previous) => {
        const next = new Set(previous)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      })
      const generate = () => {
        if (selected.size === 0 || pending || !modelReady) return
        onGenerate({ slideIds: job.slides.filter((slide) => selected.has(slide.id)).map((slide) => slide.id), course, lecture })
      }
      const detectedParts = []
      if (mergedAnimations) detectedParts.push(t('confirm.filteredAnim').replace('{n}', mergedAnimations))
      if (lowInformation) detectedParts.push(t('confirm.filteredLow').replace('{m}', lowInformation))
      return h(
        React.Fragment,
        null,
        job.slides.length === 0
          ? h('section', { className: 'crn-card crn-center-card' }, h(Icon, { name: 'slides', size: 30 }), h('p', { className: 'crn-muted', style: { marginTop: 12 } }, t('confirm.zeroSlides')), h('button', { type: 'button', className: 'crn-btn crn-btn-primary', onClick: onRetryExtract }, t('error.retryExtract')))
          : h(
              'section',
              { className: 'crn-card crn-confirm', 'aria-labelledby': 'crn-confirm-title' },
              h(
                'div',
                { className: 'crn-confirm-top' },
                h('div', null, h('h2', { className: 'crn-h2', id: 'crn-confirm-title' }, t('confirm.title')), h('p', { className: 'crn-muted' }, t('confirm.found'), ' ', h('span', { className: 'crn-confirm-count' }, job.slides.length), ' ', t('confirm.distinct'))),
                h('button', { type: 'button', className: 'crn-link-btn', onClick: () => setSelected(allSelected ? new Set() : new Set(job.slides.map((slide) => slide.id))), disabled: Boolean(pending) }, allSelected ? t('confirm.clearAll') : t('confirm.selectAll')),
              ),
              h(
                'details',
                { className: 'crn-confirm-rules' },
                h('summary', { className: 'crn-confirm-rules-summary' }, t('confirm.rulesToggle')),
                h('p', { className: 'crn-muted crn-confirm-help' }, t('confirm.hybridHelp')),
              ),
              detectedParts.length ? h('p', { className: 'crn-detect-note' }, h(Icon, { name: 'info', size: 14 }), ' ', detectedParts.join('；'), '。') : null,
              h(
                'div',
                { className: 'crn-confirm-match' },
                h(Icon, { name: 'book', size: 15 }),
                matched
                  ? h(
                      React.Fragment,
                      null,
                      h('span', null, t('confirm.matchedProfile'), '：', h('strong', null, matched.course), ` · ${matched.visionPolicy === 'all' ? t('profiles.allTag') : matched.visionPolicy === 'text' ? t('profiles.textTag') : t('profiles.autoTag')}`),
                      matched.instructions
                        ? h(
                            'span',
                            { className: 'crn-confirm-instructions' },
                            h('span', { className: showInstructions ? 'crn-confirm-instructions-text is-open' : 'crn-confirm-instructions-text' }, matched.instructions),
                            h('button', { type: 'button', className: 'crn-link-btn', onClick: () => setShowInstructions((open) => !open) }, showInstructions ? t('common.collapse') : t('common.expand')),
                          )
                        : null,
                    )
                  : h('span', null, h('strong', null, t('confirm.noProfile')), ' · ', t('profiles.defaultDesc')),
                h('button', { type: 'button', className: 'crn-link-btn', onClick: onManageProfiles }, t('confirm.manageProfiles')),
              ),
              !modelReady ? h('div', { className: 'crn-banner crn-banner-warn', style: { marginTop: 12, marginBottom: 0 } }, h(Icon, { name: 'alert', size: 17 }), t('confirm.modelUnavailable')) : null,
              h(
                'div',
                { className: 'crn-confirm-bar' },
                h(
                  'div',
                  { className: 'crn-confirm-save' },
                  h(
                    'div',
                    { className: 'crn-confirm-save-line' },
                    `${t('confirm.keep')} `,
                    h('strong', null, `${selected.size} / ${job.slides.length}`),
                    ` ${t('confirm.slide')}`.trimEnd(),
                    ` · ${t('confirm.draftSaved')}`,
                  ),
                  h('div', { className: 'crn-confirm-save-line' }, `${t('confirm.target')}：`, h('code', null, targetText)),
                ),
                h(
                  'div',
                  { className: 'crn-confirm-actions' },
                  h('button', { type: 'button', className: 'crn-btn crn-btn-ghost crn-btn-sm', onClick: onDelete, disabled: Boolean(pending), title: t('delete.action') }, h(Icon, { name: 'trash', size: 14 }), t('delete.action')),
                  h(
                    'button',
                    { type: 'button', className: 'crn-btn crn-btn-primary crn-btn-lg', onClick: generate, disabled: selected.size === 0 || Boolean(pending) || !modelReady, title: !modelReady ? t('confirm.modelUnavailable') : '' },
                    generating ? h('span', { className: 'crn-spinner crn-spinner-sm', 'aria-hidden': true }) : h(Icon, { name: 'sparkle', size: 17 }),
                    generating ? t('confirm.generating') : `${t('confirm.generate')}${selected.size ? `（${selected.size}）` : ''}`,
                  ),
                ),
              ),
              h(
                'div',
                { className: 'crn-grid', role: 'group', 'aria-label': t('confirm.title') },
                job.slides.map((slide) => {
                  const checked = selected.has(slide.id)
                  const low = Array.isArray(slide.flags) && slide.flags.includes('low-information')
                  return h(
                    'label',
                    { key: slide.id, className: 'crn-check-card', 'data-checked': checked ? 'true' : 'false', 'data-low': low ? 'true' : 'false', title: low ? t('confirm.lowHint') : '' },
                    h('input', { type: 'checkbox', className: 'crn-check-input', checked, onChange: () => toggle(slide.id), 'aria-label': `#${String(slide.index).padStart(2, '0')} ${formatTimestamp(slide.timeSeconds)}${low ? ` · ${t('confirm.lowBadge')}` : ''}` }),
                    low ? h('span', { className: 'crn-low-badge' }, t('confirm.lowBadge')) : null,
                    h('img', { className: 'crn-thumb', src: `${API}/media/${job.id}/${slide.file}`, alt: '', loading: 'lazy', draggable: false }),
                    h('span', { className: 'crn-thumb-meta' }, h('span', { className: 'crn-slide-no' }, `#${String(slide.index).padStart(2, '0')}`), h('span', { className: 'crn-slide-time' }, h(Icon, { name: 'clock', size: 12 }), formatTimestamp(slide.timeSeconds))),
                  )
                }),
              ),
              h(
                'div',
                { className: 'crn-form-row' },
                h('div', { className: 'crn-field' }, h('label', { htmlFor: 'crn-course' }, t('confirm.course')), h('input', { id: 'crn-course', className: 'crn-input', value: course, onChange: (event) => setCourse(event.target.value), placeholder: t('confirm.coursePlaceholder'), maxLength: 100, disabled: generating, list: 'crn-course-options', autoComplete: 'off' }), h('datalist', { id: 'crn-course-options' }, profiles.filter((profile) => profile.enabled !== false).map((profile) => h('option', { key: profile.id, value: profile.course })))),
                h('div', { className: 'crn-field' }, h('label', { htmlFor: 'crn-lecture' }, t('confirm.lecture')), h('input', { id: 'crn-lecture', className: 'crn-input', value: lecture, onChange: (event) => setLecture(event.target.value), placeholder: t('confirm.lecturePlaceholder'), maxLength: 100, disabled: generating })),
              ),
              h('p', { className: 'crn-form-note' }, `${t('confirm.naming')} ${t('profiles.instructionsHint')}`),
              selected.size === 0 ? h('p', { className: 'crn-form-note', style: { color: 'var(--dsw-alias-state-warn-primary)' } }, t('confirm.none')) : null,
            ),
      )
    }

    function ErrorView({ t, job, pending, onRetryExtract, onReopen, onDelete, onBack }) {
      const extractFailed = job.stage === 'extract'
      return h(
        'section',
        { className: 'crn-card crn-error-card', role: 'alert' },
        h(
          'div',
          { className: 'crn-error-head' },
          h('div', { className: 'crn-error-icon' }, h(Icon, { name: 'alert', size: 23 })),
          h('div', null, h('h2', { className: 'crn-h2' }, extractFailed ? t('error.extractTitle') : t('error.generateTitle')), h('p', { className: 'crn-muted' }, extractFailed ? t('error.hintExtract') : t('error.hintGenerate'))),
        ),
        h('div', { className: 'crn-error-message' }, job.error?.message || t('status.failed')),
        h('p', { className: 'crn-form-note' }, extractFailed ? t('import.privacy') : t('error.keepCaches')),
        h(
          'div',
          { className: 'crn-error-actions' },
          extractFailed
            ? h('button', { type: 'button', className: 'crn-btn crn-btn-primary', onClick: () => onRetryExtract(), disabled: Boolean(pending) }, pending === 'retry' ? h('span', { className: 'crn-spinner crn-spinner-sm', 'aria-hidden': true }) : h(Icon, { name: 'refreshSmall', size: 16 }), pending === 'retry' ? t('common.processing') : t('error.retryExtract'))
            : h('button', { type: 'button', className: 'crn-btn crn-btn-primary', onClick: onReopen, disabled: Boolean(pending) }, h(Icon, { name: 'edit', size: 16 }), t('error.retryGenerate')),
          h('button', { type: 'button', className: 'crn-btn crn-btn-ghost', onClick: onBack }, t('error.back')),
          h('button', { type: 'button', className: 'crn-btn crn-btn-ghost crn-btn-danger', onClick: onDelete, disabled: Boolean(pending) }, h(Icon, { name: 'trash', size: 14 }), t('delete.action')),
        ),
      )
    }

    function ResultView({ t, job, pending, onReopen, onDelete, onBack, onFlash }) {
      const [copied, setCopied] = useState('')
      const copy = async (value, successKey, token) => {
        try {
          await navigator.clipboard.writeText(value)
          setCopied(token)
          onFlash('success', t(successKey))
          setTimeout(() => setCopied(''), 2000)
        } catch {
          onFlash('error', t('result.copyFailed'))
        }
      }
      if (!job.note) {
        return h(
          'section',
          { className: 'crn-card crn-error-card' },
          h('div', { className: 'crn-error-head' }, h('div', { className: 'crn-error-icon' }, h(Icon, { name: 'alert', size: 23 })), h('div', null, h('h2', { className: 'crn-h2' }, t('result.successTitle')), h('p', { className: 'crn-error-message' }, t('result.noNote')))),
          h('div', { className: 'crn-error-actions' }, h('button', { type: 'button', className: 'crn-btn crn-btn-primary', onClick: onReopen, disabled: Boolean(pending) }, t('result.adjust')), h('button', { type: 'button', className: 'crn-btn crn-btn-ghost', onClick: onDelete, disabled: Boolean(pending) }, t('delete.action'))),
        )
      }
      const characters = job.note.replace(/\s/g, '').length
      const fileName = job.outputPath ? job.outputPath.split(/[\\/]/).pop() : ''
      return h(
        React.Fragment,
        null,
        h(
          'section',
          { className: 'crn-card', 'aria-labelledby': 'crn-result-title' },
          h(
            'div',
            { className: 'crn-result-head' },
            h('div', { className: 'crn-success-icon' }, h(Icon, { name: 'checkCircle', size: 25 })),
            h(
              'div',
              { className: 'crn-result-main' },
              h('h2', { className: 'crn-h2', id: 'crn-result-title' }, t('result.successTitle')),
              h('p', { className: 'crn-muted' }, t('result.successDesc'), fileName ? ` ${fileName}` : ''),
              h(
                'div',
                { className: 'crn-result-stats' },
                h('span', { className: 'crn-pill crn-pill-success' }, h(Icon, { name: 'check', size: 12 }), `${job.slides.filter((slide) => job.selection.includes(slide.id)).length || job.selection.length} ${t('result.slides')}`),
                h('span', { className: 'crn-pill' }, `${characters.toLocaleString()} ${t('result.characters')}`),
                job.modeSummary?.textSlides !== undefined ? h('span', { className: 'crn-pill' }, `${t('result.ocrText')} ${job.modeSummary.textSlides} ${t('result.units')}`) : null,
                job.modeSummary?.visualSlides !== undefined ? h('span', { className: 'crn-pill' }, `${t('result.visualReviewed')} ${job.modeSummary.visualSlides} ${t('result.units')}`) : null,
                h('span', { className: 'crn-pill crn-pill-accent' }, h(Icon, { name: 'book', size: 12 }), `${t('result.profile')}：${job.profileName || t('result.profileNone')}`),
                job.autoMode ? h('span', { className: 'crn-pill crn-pill-accent' }, h(Icon, { name: 'sparkle', size: 12 }), t('result.autoMode')) : null,
                job.autoMode ? h('span', { className: 'crn-pill' }, t('result.markerFiltered').replace('{n}', job.detection?.markerFiltered ?? 0)) : null,
                job.usage ? h('span', { className: 'crn-pill', title: job.usage }, job.usage) : null,
                job.models?.text ? h('span', { className: 'crn-pill', title: `${t('result.textModel')}：${job.models.text.provider} / ${job.models.text.model}` }, h(Icon, { name: 'sparkle', size: 12 }), `${t('result.textModel')} ${job.models.text.model}`) : job.model?.model ? h('span', { className: 'crn-pill', title: `${t('result.model')}：${job.model.provider} / ${job.model.model}` }, h(Icon, { name: 'sparkle', size: 12 }), job.model.model) : null,
                job.models?.vision ? h('span', { className: 'crn-pill', title: `${t('result.visionModel')}：${job.models.vision.provider} / ${job.models.vision.model}` }, h(Icon, { name: 'slides', size: 12 }), `${t('result.visionModel')} ${job.models.vision.model}`) : null,
              ),
              h(
                'div',
                { className: 'crn-result-actions' },
                h('button', { type: 'button', className: 'crn-btn crn-btn-primary', onClick: () => copy(job.note, copied === 'md' ? 'result.copiedMd' : 'result.copyMd', 'md') }, h(Icon, { name: copied === 'md' ? 'check' : 'copy', size: 15 }), copied === 'md' ? t('result.copiedMd') : t('result.copyMd')),
                job.outputPath ? h('button', { type: 'button', className: 'crn-btn', onClick: () => copy(job.outputPath, copied === 'path' ? 'result.copiedPath' : 'result.copyPath', 'path') }, h(Icon, { name: 'copy', size: 15 }), copied === 'path' ? t('result.copiedPath') : t('result.copyPath')) : null,
              ),
            ),
          ),
          job.outputPath
            ? h('div', { className: 'crn-path-box' }, h('span', { className: 'crn-path-label' }, t('result.location')), h('span', { className: 'crn-path-value' }, job.outputPath))
            : null,
          h('div', { className: 'crn-preview-head' }, h('span', { className: 'crn-preview-title' }, h(Icon, { name: 'file', size: 15 }), t('result.preview')), h('span', { className: 'crn-pill' }, 'Markdown')),
          h('pre', { className: 'crn-markdown', tabIndex: 0, 'aria-label': t('result.preview') }, job.note),
          h(
            'div',
            { className: 'crn-result-foot' },
            h('span', { className: 'crn-result-foot-note' }, job.models ? `${t('result.textModel')}：${job.models.text.provider} / ${job.models.text.model} · ${t('result.visionModel')}：${job.models.vision ? `${job.models.vision.provider} / ${job.models.vision.model}` : t('confirm.visionNotNeeded')}` : `${t('progress.modelNote')}${job.model?.model ? ` · ${job.model.model}` : ''}`),
            h(
              'div',
              { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
              h('button', { type: 'button', className: 'crn-btn crn-btn-sm', onClick: onReopen, disabled: Boolean(pending) }, h(Icon, { name: 'edit', size: 14 }), t('result.adjust')),
              h('button', { type: 'button', className: 'crn-btn crn-btn-ghost crn-btn-sm', onClick: onBack }, h(Icon, { name: 'plus', size: 14 }), t('result.newOne')),
            ),
          ),
        ),
        h(
          'div',
          { style: { display: 'flex', justifyContent: 'flex-end', marginTop: 12 } },
          h('button', { type: 'button', className: 'crn-btn crn-btn-ghost crn-btn-sm', onClick: onDelete, disabled: Boolean(pending) }, h(Icon, { name: 'trash', size: 14 }), t('delete.action')),
        ),
      )
    }

    function JobView({ t, job, state, pending, onBack, onGenerate, onCancel, onReopen, onRetryExtract, onDelete, onSaveDraft, onFlash, onManageProfiles }) {
      if (!job) return h('div', { className: 'crn-card crn-loading' }, h('span', { className: 'crn-spinner crn-spinner-sm', 'aria-hidden': true }), t('job.loading'))
      const busy = job.status === 'extracting' || job.status === 'generating'
      return h(
        React.Fragment,
        null,
        h(
          'div',
          { className: 'crn-job-head' },
          h('button', { type: 'button', className: 'crn-back', onClick: onBack }, h(Icon, { name: 'arrowLeft', size: 14 }), t('job.back')),
          h(
            'div',
            { className: 'crn-job-title-row' },
            h('div', { className: 'crn-job-icon' }, h(Icon, { name: 'video', size: 21 })),
            h(
              'div',
              { className: 'crn-job-name-wrap' },
              h('h2', { className: 'crn-job-name', title: job.video.name }, job.video.name),
              h(
                'div',
                { className: 'crn-job-meta' },
                job.video.durationSeconds ? h('span', { className: 'crn-meta-item' }, h(Icon, { name: 'clock', size: 13 }), `${t('job.duration')} ${formatDuration(job.video.durationSeconds)}`) : null,
                job.video.size ? h('span', { className: 'crn-meta-item' }, formatBytes(job.video.size)) : null,
                job.video.width && job.video.height ? h('span', { className: 'crn-meta-item' }, `${job.video.width} × ${job.video.height}`) : null,
                h('span', { className: 'crn-meta-item' }, t('job.videoInfo')),
              ),
            ),
            h('span', { className: `crn-pill crn-job-state crn-pill-${statusTone(job.status)}` }, t(`status.${job.status}`)),
          ),
        ),
        busy ? h(ProgressView, { t, job, pending, onCancel }) : null,
        job.status === 'awaiting_confirmation' ? h(ConfirmView, { key: job.id, t, job, state, pending, onGenerate, onRetryExtract, onDelete, onSaveDraft, onManageProfiles }) : null,
        job.status === 'failed' ? h(ErrorView, { t, job, pending, onRetryExtract, onReopen, onDelete, onBack }) : null,
        job.status === 'done' ? h(ResultView, { t, job, pending, onReopen, onDelete, onBack, onFlash }) : null,
      )
    }

    function Panel({ ctx, t }) {
      const [state, setState] = useState(null)
      const [loaded, setLoaded] = useState(false)
      const [selectedId, setSelectedId] = useState(null)
      const [job, setJob] = useState(null)
      const [pending, setPending] = useState('')
      const [banner, setBanner] = useState(null)
      const [profilesOpen, setProfilesOpen] = useState(false)
      const [modelsOpen, setModelsOpen] = useState(true)
      const mounted = useRef(true)
      const selectedRef = useRef(null)
      const inFlight = useRef(false)
      selectedRef.current = selectedId

      const chooseJob = useCallback((id) => {
        selectedRef.current = id
        setSelectedId(id)
        setModelsOpen(!id)
        if (!id) setJob(null)
      }, [])

      const refresh = useCallback(async () => {
        if (inFlight.current) return
        inFlight.current = true
        try {
          const nextState = await request('/state')
          if (!mounted.current) return
          setState(nextState)
          setLoaded(true)
          const id = selectedRef.current
          if (id) {
            try {
              const detail = await request(`/jobs/${id}`)
              if (mounted.current && selectedRef.current === id) setJob(detail.job)
            } catch (error) {
              if (error.status === 404 && mounted.current) {
                selectedRef.current = null
                setSelectedId(null)
                setJob(null)
                setBanner({ kind: 'error', message: error.message })
              } else if (mounted.current) {
                setBanner((old) => old || { kind: 'error', message: error.message })
              }
            }
          }
        } catch (error) {
          if (mounted.current) {
            setLoaded(true)
            setBanner({ kind: 'error', message: error.message })
          }
        } finally {
          inFlight.current = false
        }
      }, [])

      useEffect(() => {
        mounted.current = true
        refresh()
        const timer = setInterval(refresh, 900)
        return () => {
          mounted.current = false
          clearInterval(timer)
        }
      }, [refresh])

      useEffect(() => {
        if (!banner || banner.kind !== 'success') return undefined
        const timer = setTimeout(() => {
          if (mounted.current) setBanner((old) => (old === banner ? null : old))
        }, 3500)
        return () => clearTimeout(timer)
      }, [banner])

      const flash = useCallback((kind, message) => {
        if (mounted.current) setBanner({ kind, message })
      }, [])

      const act = useCallback(async (name, action) => {
        setPending(name)
        setBanner(null)
        try {
          return await action()
        } catch (error) {
          if (mounted.current) setBanner({ kind: 'error', message: String(error?.message || error) })
          return null
        } finally {
          if (mounted.current) setPending('')
        }
      }, [])

      const saveSettings = useCallback((patch) => act('settings', async () => {
        const next = await request('/settings', { body: patch })
        if (mounted.current) {
          setState(next)
          const chosen = selectedRef.current
          if (chosen && !next.jobs.some((item) => item.id === chosen)) chooseJob(null)
          setBanner({ kind: 'success', message: t('settings.configSaved') })
        }
      }), [act, chooseJob, t])

      const saveProfile = useCallback((profile) => act('profile-save', async () => {
        const result = await request('/profiles', { body: profile })
        if (mounted.current) {
          setState(result.state)
          setBanner({ kind: 'success', message: t('profiles.saved') })
        }
        return result.profile
      }), [act, t])

      const deleteProfile = useCallback((profile) => {
        if (!window.confirm(t('profiles.confirmDelete'))) return Promise.resolve(false)
        return act('profile-delete', async () => {
          const result = await request(`/profiles/${profile.id}/delete`, { body: {} })
          if (mounted.current) {
            setState(result.state)
            setBanner({ kind: 'success', message: t('profiles.deleted') })
          }
          return true
        })
      }, [act, t])

      const startJob = useCallback((videoPath, options = {}) => act(options.auto === true ? 'oneclick' : 'create', async () => {
        const result = await request('/jobs', { body: { videoPath, ...options } })
        selectedRef.current = result.job.id
        setSelectedId(result.job.id)
        setModelsOpen(false)
        setJob(result.job)
        refresh()
      }), [act, refresh])

      const calibrateMarkers = useCallback((profileId, input) => act('marker-calibrate', async () => {
        const result = await request(`/profiles/${profileId}/markers/calibrate`, { body: input })
        if (mounted.current) {
          setState(result.state)
          setBanner({ kind: 'success', message: t('profiles.calibrated') })
        }
        return true
      }), [act, t])

      const clearMarkers = useCallback((profileId) => act('marker-clear', async () => {
        const result = await request(`/profiles/${profileId}/markers/clear`, { body: {} })
        if (mounted.current) {
          setState(result.state)
          setBanner({ kind: 'success', message: t('profiles.markersCleared') })
        }
        return true
      }), [act, t])

      const saveDraft = useCallback((id, payload) => {
        request(`/jobs/${id}/draft`, { body: payload }).catch((error) => {
          // A draft may race with generation or deletion; those transitions win.
          if (error?.status === 409 || error?.status === 404) return
          if (mounted.current) setBanner((old) => old || { kind: 'warn', message: `${t('confirm.draftError')}${String(error?.message || error)}` })
        })
      }, [t])

      const generate = useCallback((payload) => {
        const id = selectedRef.current
        return act('generate', async () => {
          const result = await request(`/jobs/${id}/generate`, { body: payload })
          if (mounted.current && selectedRef.current === id) setJob(result.job)
        })
      }, [act])

      const cancel = useCallback(() => {
        const id = selectedRef.current
        return act('cancel', async () => {
          const result = await request(`/jobs/${id}/cancel`, { body: {} })
          if (mounted.current && selectedRef.current === id) setJob(result.job)
        })
      }, [act])

      const reopen = useCallback(() => {
        const id = selectedRef.current
        return act('reopen', async () => {
          const result = await request(`/jobs/${id}/reopen`, { body: {} })
          if (mounted.current && selectedRef.current === id) setJob(result.job)
        })
      }, [act])

      const retryExtract = useCallback(() => {
        const id = selectedRef.current
        return act('retry', async () => {
          const result = await request(`/jobs/${id}/retry`, { body: {} })
          if (mounted.current && selectedRef.current === id) setJob(result.job)
        })
      }, [act])

      const onBack = useCallback(() => {
        chooseJob(null)
        setBanner(null)
        refresh()
      }, [chooseJob, refresh])

      const removeJob = useCallback(() => {
        const id = selectedRef.current
        if (!id || !window.confirm(t('delete.confirm'))) return undefined
        return act('delete', async () => {
          await request(`/jobs/${id}/delete`, { body: { deleteOutput: false } })
          chooseJob(null)
          setBanner({ kind: 'success', message: t('delete.done') })
          refresh()
        })
      }, [act, chooseJob, refresh, t])

      const pickDirectory = useMemo(() => {
        const ui = ctx?.uiWorkspace || ctx?.get?.('uiWorkspace')
        return ui?.pickDirectory ? () => ui.pickDirectory() : null
      }, [ctx])

      let content
      if (!state && !loaded) {
        content = h('div', { className: 'crn-card crn-loading' }, h('span', { className: 'crn-spinner crn-spinner-sm', 'aria-hidden': true }), t('app.loading'))
      } else if (!state) {
        content = h(
          'div',
          { className: 'crn-card crn-center-card' },
          h('h2', { className: 'crn-h2' }, t('app.loadFailed')),
          banner ? h('div', { style: { display: 'flex', justifyContent: 'center' } }, h(Banner, { kind: banner.kind, message: banner.message })) : null,
          h('button', { type: 'button', className: 'crn-btn crn-btn-primary', onClick: () => { setBanner(null); refresh() } }, t('app.retry')),
        )
      } else {
        const modelPanel = (compact) =>
          h(ModelPanel, {
            t,
            state,
            pending,
            onSave: saveSettings,
            compact,
            open: modelsOpen,
            onToggle: () => setModelsOpen((open) => !open),
            profilesOpen,
            onOpenProfiles: () => setProfilesOpen((open) => !open),
          })
        content = h(
          React.Fragment,
          null,
          banner ? h(Banner, { kind: banner.kind, message: banner.message }) : null,
          profilesOpen ? h(ProfileManager, { t, state, pending, onSave: saveProfile, onDelete: deleteProfile, onCalibrate: calibrateMarkers, onClearMarkers: clearMarkers, onClose: () => setProfilesOpen(false) }) : null,
          state.ffmpegReady === false ? h(Banner, { kind: 'warn', message: '没有找到内置的 FFmpeg，无法提取画面。请重新安装插件及其依赖。' }) : null,
          selectedId
            ? h(
                React.Fragment,
                null,
                modelPanel(true),
                h(JobView, {
                  t,
                  job: job && job.id === selectedId ? job : null,
                  state,
                  pending,
                  onBack,
                  onGenerate: generate,
                  onCancel: cancel,
                  onReopen: reopen,
                  onRetryExtract: retryExtract,
                  onDelete: removeJob,
                  onSaveDraft: saveDraft,
                  onFlash: flash,
                  onManageProfiles: () => setProfilesOpen(true),
                }),
              )
            : h(
                'div',
                { className: 'crn-home' },
                h('div', { className: 'crn-home-main' }, h(ImportView, { t, state, pickDirectory, onStart: startJob, pending, onSaveSettings: saveSettings })),
                h('aside', { className: 'crn-home-side' }, modelPanel(false), h(History, { t, jobs: state.jobs, onSelect: chooseJob })),
              ),
        )
      }
      return h('div', { className: 'crn-root' }, h('style', null, CSS), h('div', { className: 'crn-shell' }, h(Header, { t, state }), content))
    }

    return {
      name: NS,
      inject: ['slots', 'locale', 'uiWorkspace'],
      apply(ctx) {
        ctx.effect(() => {
          const disposers = [
            ctx.locale.register(NS, 'zh', ZH),
            ctx.locale.register(NS, 'zh-CN', ZH),
            ctx.locale.register(NS, 'en', EN),
            ctx.locale.register(NS, 'en-US', EN),
          ]
          return () => disposers.forEach((dispose) => dispose())
        }, 'course-replay-notes: dictionaries')
        const locale = ctx.locale
        const t = (key) => {
          const value = locale.bind(NS)(key)
          return value === key ? key : value
        }
        const renderPanel = () => h(Panel, { ctx, t })
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: NS }, renderPanel))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: NS, order: 30, label: () => t('app.title') }, SidebarGlyph))
        ctx.slots.inject('settings.section.icon', () => ctx.slots.register({ name: 'settings.section.icon', id: NS, order: 30, label: () => t('settings.navLabel') }, ({ size = 18, active = false } = {}) => h(SidebarGlyph, { size, active })))
        ctx.slots.inject('settings.section', () => ctx.slots.register({ name: 'settings.section', id: NS, order: 30, label: () => t('settings.navLabel') }, () => h(NativeSettings, { t })))
      },
    }
  },
})
