import { ProjectRepository } from '../projects/repositories/project.repository.js';
import { TaskModel } from './models/task.model.js';

/**
 * Numbers cards made before card numbers existed, oldest first, after the project's newest number.
 * Runs on every start and only touches cards that have no number yet.
 */
export const numberOldTasks = async (projects = new ProjectRepository()): Promise<number> => {
  let numbered = 0;
  const projectIds = await TaskModel.distinct('projectId', { number: null });
  for (const projectId of projectIds) {
    const tasks = await TaskModel.find({ projectId, number: null })
      .sort({ createdAt: 1, _id: 1 })
      .select('_id');
    const first = await projects.reserveTaskNumbers(projectId, tasks.length);
    if (first === null) continue;
    await TaskModel.bulkWrite(
      tasks.map((task, index) => ({
        updateOne: { filter: { _id: task._id, number: null }, update: { number: first + index } },
      })),
    );
    numbered += tasks.length;
  }
  return numbered;
};
