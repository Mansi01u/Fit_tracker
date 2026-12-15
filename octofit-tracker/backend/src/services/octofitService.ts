import { Types } from 'mongoose';
import { Activity, Team, User, Workout } from '../models/index.js';

type InputRecord = Record<string, unknown>;

function isInputRecord(input: unknown): input is InputRecord {
  return typeof input === 'object' && input !== null && !Array.isArray(input);
}

function clientError(message: string, status: number) {
  return Object.assign(new Error(message), { status });
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!isInputRecord(input)) {
    throw clientError('Activity details are required', 400);
  }

  const { userId, teamId, type, minutes } = input;
  if (typeof userId !== 'string' || typeof teamId !== 'string' ||
      typeof type !== 'string' || type.trim().length === 0 ||
      typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) {
    throw clientError('Valid userId, teamId, type, and positive minutes are required', 400);
  }
  if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(teamId)) {
    throw clientError('userId and teamId must be valid MongoDB IDs', 400);
  }

  const [user, team] = await Promise.all([
    User.findById(userId).select('_id'),
    Team.findById(teamId).select('_id'),
  ]);
  if (!user || !team) {
    throw clientError('The referenced user or team was not found', 404);
  }

  return Activity.create({
    user: user._id,
    team: team._id,
    type,
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!isInputRecord(input)) {
    throw clientError('Team details are required', 400);
  }

  const { name, mascot, members } = input;
  if (typeof name !== 'string' || name.trim().length === 0) {
    throw clientError('A team name is required', 400);
  }
  if (typeof mascot !== 'string' || mascot.trim().length === 0) {
    throw clientError('A team mascot is required', 400);
  }
  if (members !== undefined && (
    !Array.isArray(members) ||
    !members.every((member) => typeof member === 'string' && Types.ObjectId.isValid(member))
  )) {
    throw clientError('members must be an array of valid MongoDB user IDs', 400);
  }

  return Team.create({ name, mascot, members });
}

export async function getLeaderboard() {
  const activities = await Activity.find().select('team points').lean();
  const pointsByTeam = new Map<string, number>();

  for (const activity of activities) {
    const teamId = activity.team.toString();
    pointsByTeam.set(teamId, (pointsByTeam.get(teamId) ?? 0) + activity.points);
  }

  if (pointsByTeam.size === 0) {
    return [];
  }

  const teams = await Team.find({ _id: { $in: [...pointsByTeam.keys()] } }).select('_id name').lean();
  const namesByTeam = new Map(teams.map((team) => [team._id.toString(), team.name]));

  return [...pointsByTeam.entries()]
    .flatMap(([teamId, totalPoints]) => {
      const teamName = namesByTeam.get(teamId);
      return teamName === undefined ? [] : [{ teamName, totalPoints }];
    })
    .sort((left, right) => right.totalPoints - left.totalPoints)
    .map(({ teamName, totalPoints }, index) => ({ teamName, totalPoints, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const user = await User.findOne({ email: userEmail }).select('_id fitnessGoal').lean();
  if (!user) {
    throw clientError('User not found', 404);
  }

  const workouts = await Workout.find().lean();
  const goal = user.fitnessGoal.toLowerCase();
  const goalMatch = workouts.find((workout) => workout.focus.toLowerCase() === goal);
  if (goalMatch) {
    return [{ ...goalMatch, reason: `Recommended to support your ${user.fitnessGoal} goal.` }];
  }

  const recentActivity = await Activity.findOne({ user: user._id }).sort({ occurredAt: -1 }).lean();
  if (!recentActivity) {
    return [];
  }

  const activityFocus = recentActivity.type.toLowerCase();
  const activityMatch = workouts.find((workout) => workout.focus.toLowerCase() === activityFocus);
  if (!activityMatch) {
    return [];
  }

  return [{ ...activityMatch, reason: `Recommended based on your recent ${recentActivity.type} activity.` }];
}

export { User };
