export const idiomLevels = ['student', 'advanced', 'expert'] as const
export type IdiomLevel = typeof idiomLevels[number]
export const idiomLabels: Record<IdiomLevel, string> = {
	student: '中小学生', advanced: '进阶', expert: '高阶'
}
export const idiomStageCount = 5000
export const idiomShardSize = 200
export const idiomBankVersion = 1

export function isIdiomLevel(value: unknown): value is IdiomLevel {
	return idiomLevels.some(level => level === value)
}
