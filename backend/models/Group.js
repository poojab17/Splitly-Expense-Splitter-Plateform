import mongoose from 'mongoose';

export const GROUP_ILLUSTRATIONS = ['mint', 'pink', 'blue', 'yellow', 'peach'];

export const GROUP_COLORS = [
  '#e7f7dc', // pastel mint
  '#ffe3e6', // pastel pink
  '#e3f0ff', // pastel baby blue
  '#fff4cc', // pastel butter yellow
  '#ffead6', // pastel peach
];

const formatUserRef = (value) => {
  if (!value) return null;
  if (typeof value === 'object' && value._id) {
    return {
      id: value._id.toString(),
      name: value.name,
      email: value.email,
      avatar: value.avatar ?? null,
    };
  }
  return value.toString();
};

const groupSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Group name is required.'],
      trim: true,
      minlength: [2, 'Group name must be at least 2 characters long.'],
      maxlength: [80, 'Group name must be at most 80 characters long.'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Description must be at most 300 characters long.'],
    },
    illustration: {
      type: String,
      enum: GROUP_ILLUSTRATIONS,
      default: 'blue',
    },
    color: {
      type: String,
      enum: GROUP_COLORS,
      default: '#e3f0ff',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    members: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          required: true,
        },
      ],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        ret.id = ret._id.toString();
        ret.createdBy = formatUserRef(ret.createdBy);
        ret.members = Array.isArray(ret.members) ? ret.members.map(formatUserRef) : [];
        ret.memberCount = ret.members.length;
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

groupSchema.index({ members: 1, updatedAt: -1 });
groupSchema.index({ createdBy: 1 });

groupSchema.methods.toSafeObject = function toSafeObject() {
  const members = Array.isArray(this.members) ? this.members.map(formatUserRef) : [];
  return {
    id: this._id.toString(),
    name: this.name,
    description: this.description ?? '',
    illustration: this.illustration,
    color: this.color,
    createdBy: formatUserRef(this.createdBy),
    members,
    memberCount: members.length,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const Group = mongoose.model('Group', groupSchema);

export default Group;
